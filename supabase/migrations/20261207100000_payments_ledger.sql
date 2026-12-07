-- Payments, the ledger (payments-spec.md, sections 4 to 6; build plan P.1). Money received from a
-- client is recorded once, put against its invoices, and undone only by a new record, never edited or
-- deleted. What an invoice still owes comes from one view, invoice_balances. Statements and billing
-- contacts get their tables here; their functions come with their screens (P.3, P.4).
--
-- The write functions run for the server, as every other write does: called with the server's key
-- for a person, whose permission each checks with private.require. The browser only reads, through
-- row-level security. correct_invoice and revise_invoice change from their live definitions, by
-- exact text, so a void or a smaller revision returns the money applied to credit.

-- ---------------------------------------------------------------------------
-- The permission: payments.manage, for Administrador and Facturación
-- ---------------------------------------------------------------------------

create or replace function private.permission_ok(permission text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select permission in (
    'office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'products.manage', 'payments.manage',
    'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage',
    'drive.open', 'loading.mark', 'deliveries.record',
    'order.open', 'orders.place', 'orders.change', 'deliveries.sign'
  )
$$;

update public.roles r set permissions = array(select distinct p from unnest(r.permissions || array['payments.manage']) as p order by p)
where r.ready in ('admin', 'billing');

create function private.rewrite_function(p_schema text, p_name text, p_old text, p_new text) returns void language plpgsql as $$
declare definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = p_schema and p.proname = p_name;
  if definition is null then raise exception 'Function %.% not found', p_schema, p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function %.% does not hold the expected text exactly once', p_schema, p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

select private.rewrite_function('private', 'seed_roles',
  $old$'office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'products.manage',
      'settings.manage',$old$,
  $new$'office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'products.manage', 'payments.manage',
      'settings.manage',$new$);
select private.rewrite_function('private', 'seed_roles',
  $old$(p_business, 'billing', array['office.open', 'orders.edit', 'orders.invoice', 'prices.set']),$old$,
  $new$(p_business, 'billing', array['office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'payments.manage']),$new$);
-- Someone who keeps payments reads what the office reads.
select private.rewrite_function('private', 'my_businesses',
  $old$'office.open', 'orders.edit', 'prices.set', 'products.manage',$old$,
  $new$'office.open', 'orders.edit', 'prices.set', 'products.manage', 'payments.manage',$new$);

-- Whether the signed-in person may keep payments, so a use case refuses before it asks for more.
create function public.may_manage_payments(p_business uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.can((select auth.uid()), p_business, 'payments.manage')
$$;
revoke execute on function public.may_manage_payments(uuid) from public, anon;
grant execute on function public.may_manage_payments(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------

alter table public.business_settings
  add column next_statement_number bigint not null default 1001 check (next_statement_number > 0),
  -- Terms, methods and the statement settings (spec section 7); a key left out is its default.
  add column payments jsonb not null default '{}' check (jsonb_typeof(payments) = 'object'),
  -- When the opening balance was set: { as_of, request, at, payments, cents }. Null until it is.
  add column opening_balance jsonb check (opening_balance is null or jsonb_typeof(opening_balance) = 'object');

-- A client's own terms and payment settings; a key left out is the business's.
alter table public.client_settings
  add column payments jsonb not null default '{}' check (jsonb_typeof(payments) = 'object');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.statements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  client_id uuid not null,
  number bigint not null check (number > 0),
  as_of date not null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'canceled')),
  total_cents bigint not null check (total_cents >= 0),
  prepared_by uuid references public.memberships (id),
  prepared_via text not null check (char_length(prepared_via) between 1 and 40),
  prepared_at timestamptz not null default now(),
  sent_to text[] not null default '{}',
  sent_by uuid references public.memberships (id),
  sent_at timestamptz,
  pdf_path text,
  sheet_path text,
  send_result jsonb,
  cancel_reason text check (char_length(cancel_reason) <= 280),
  request_id uuid not null,
  foreign key (client_id, business_id) references public.clients (id, business_id),
  unique (id, business_id),
  unique (business_id, number),
  unique (business_id, request_id)
);
create index on public.statements (business_id, client_id, as_of desc);

create table public.statement_invoices (
  statement_id uuid not null,
  business_id uuid not null,
  invoice_id uuid not null,
  location_id uuid not null,
  owed_cents bigint not null check (owed_cents >= 0),
  revision integer not null,
  primary key (statement_id, invoice_id),
  foreign key (statement_id, business_id) references public.statements (id, business_id),
  foreign key (invoice_id, business_id) references public.invoices (id, business_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  client_id uuid not null,
  received_on date not null,
  amount_cents bigint not null check (amount_cents > 0),
  method text not null check (method in ('check', 'bank_transfer', 'zelle', 'cash', 'card', 'other', 'opening_balance')),
  reference text check (char_length(reference) between 1 and 60),
  note text check (char_length(note) between 1 and 280),
  statement_id uuid,
  request_id uuid not null,
  recorded_by uuid references public.memberships (id),
  recorded_via text not null check (char_length(recorded_via) between 1 and 40),
  recorded_at timestamptz not null default now(),
  foreign key (client_id, business_id) references public.clients (id, business_id),
  foreign key (statement_id, business_id) references public.statements (id, business_id),
  unique (id, business_id),
  unique (business_id, request_id)
);
create index on public.payments (business_id, client_id, received_on);

create table public.payment_applications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  payment_id uuid not null,
  invoice_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  -- The batch it was applied in: a retry of the same batch applies nothing again.
  request_id uuid not null,
  applied_by uuid references public.memberships (id),
  applied_via text not null check (char_length(applied_via) between 1 and 40),
  applied_at timestamptz not null default now(),
  foreign key (payment_id, business_id) references public.payments (id, business_id),
  foreign key (invoice_id, business_id) references public.invoices (id, business_id),
  unique (id, business_id)
);
create index on public.payment_applications (invoice_id);
create index on public.payment_applications (payment_id);
create index on public.payment_applications (business_id, request_id);

-- Undoing: one row per application undone, and one more with no application for a whole payment
-- reversed, so what is live is always the amount less its reversals.
create table public.payment_reversals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  payment_id uuid not null,
  application_id uuid,
  amount_cents bigint not null check (amount_cents > 0),
  reason text not null check (char_length(reason) between 1 and 280),
  kind text not null check (kind in ('bounced', 'mistake', 'moved', 'void', 'revision')),
  reversed_by uuid references public.memberships (id),
  reversed_via text not null check (char_length(reversed_via) between 1 and 40),
  reversed_at timestamptz not null default now(),
  foreign key (payment_id, business_id) references public.payments (id, business_id),
  foreign key (application_id, business_id) references public.payment_applications (id, business_id)
);
create index on public.payment_reversals (payment_id);
create index on public.payment_reversals (application_id);
create unique index payment_reversed_once on public.payment_reversals (payment_id) where application_id is null;

create table public.client_billing_contacts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  client_id uuid not null,
  name text check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254 and email like '%_@_%'),
  receives_statements boolean not null default true,
  receives_receipts boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (client_id, business_id) references public.clients (id, business_id) on delete cascade
);
create unique index on public.client_billing_contacts (client_id, lower(email)) where active;

-- Money is never changed or taken away, whoever asks.
create function private.keep_money_unchanged() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'money_locked' using errcode = 'P0001';
end;
$$;
create trigger keep_money_unchanged before update or delete on public.payments
for each row execute function private.keep_money_unchanged();
create trigger keep_money_unchanged before update or delete on public.payment_applications
for each row execute function private.keep_money_unchanged();
create trigger keep_money_unchanged before update or delete on public.payment_reversals
for each row execute function private.keep_money_unchanged();
create trigger keep_money_unchanged before update or delete on public.statement_invoices
for each row execute function private.keep_money_unchanged();
revoke update, delete, truncate on public.payment_applications, public.payment_reversals, public.statement_invoices from service_role;
-- Payments keep the right to update only so their rows can be locked (for update); the trigger above
-- still refuses every change.
revoke delete, truncate on public.payments from service_role;
revoke delete, truncate on public.statements from service_role;

-- ---------------------------------------------------------------------------
-- What is live: applications, payments, invoices, clients
-- ---------------------------------------------------------------------------

-- The client's terms, else the business's, else 30 days.
create function private.terms_of(p_business uuid, p_client uuid)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select (s.payments ->> 'terms')::integer from public.client_settings s
     where s.client_id = p_client and s.payments ->> 'terms' in ('0', '7', '15', '30', '45', '60')),
    (select (s.payments ->> 'terms')::integer from public.business_settings s
     where s.business_id = p_business and s.payments ->> 'terms' in ('0', '7', '15', '30', '45', '60')),
    30)
$$;

-- Today where the business is.
create function private.business_today(p_business uuid)
returns date
language sql stable security definer
set search_path = ''
as $$
  select (now() at time zone b.time_zone)::date from public.businesses b where b.id = p_business
$$;

revoke execute on function private.terms_of(uuid, uuid), private.business_today(uuid), private.keep_money_unchanged() from public, anon;
grant execute on function private.terms_of(uuid, uuid), private.business_today(uuid) to authenticated, service_role;

create view public.live_payment_applications with (security_invoker = true) as
select a.id, a.business_id, a.payment_id, a.invoice_id, a.applied_at, a.applied_by, a.applied_via,
  a.amount_cents as applied_cents,
  (a.amount_cents - coalesce((select sum(r.amount_cents) from public.payment_reversals r where r.application_id = a.id), 0))::bigint as amount_cents
from public.payment_applications a;

create view public.payment_balances with (security_invoker = true) as
select p.id, p.business_id, p.client_id, p.received_on, p.amount_cents, p.method, p.reference, p.note, p.statement_id,
  p.recorded_by, p.recorded_via, p.recorded_at,
  w.id is not null as reversed,
  w.reason as reversed_reason,
  w.kind as reversed_kind,
  w.reversed_at,
  coalesce(a.applied, 0)::bigint as applied_cents,
  (case when w.id is null then p.amount_cents - coalesce(a.applied, 0) else 0 end)::bigint as credit_cents
from public.payments p
left join public.payment_reversals w on w.payment_id = p.id and w.application_id is null
left join lateral (select sum(l.amount_cents) as applied from public.live_payment_applications l where l.payment_id = p.id) a on true;

create view public.invoice_balances with (security_invoker = true) as
select b.id, b.business_id, b.client_id, b.location_id, b.order_id, b.number, b.revision, b.date, b.total_cents, b.credited_cents,
  coalesce(p.paid, 0)::bigint as paid_cents,
  greatest(b.owed_cents - coalesce(p.paid, 0), 0)::bigint as owed_cents,
  case when coalesce(p.paid, 0) >= b.owed_cents then 'paid' when coalesce(p.paid, 0) > 0 then 'partly_paid' else 'unpaid' end as status,
  (b.date + t.terms) as due_on,
  case when b.owed_cents - coalesce(p.paid, 0) > 0 then greatest(0, private.business_today(b.business_id) - (b.date + t.terms)) else 0 end as days_overdue,
  p.last_paid_on
from public.billable_invoices b
cross join lateral (select private.terms_of(b.business_id, b.client_id) as terms) t
left join lateral (
  select sum(l.amount_cents) as paid, max(pay.received_on) filter (where l.amount_cents > 0) as last_paid_on
  from public.live_payment_applications l join public.payments pay on pay.id = l.payment_id
  where l.invoice_id = b.id
) p on true;

-- Per client (location_id null) and per location: what is owed, overdue, aging; credit on the client row.
create view public.client_balances with (security_invoker = true) as
select c.business_id, c.id as client_id, g.location_id,
  coalesce(g.owed, 0)::bigint as owed_cents,
  coalesce(g.overdue, 0)::bigint as overdue_cents,
  case when g.location_id is null then coalesce(cr.credit, 0) end::bigint as credit_cents,
  coalesce(g.current, 0)::bigint as current_cents,
  coalesce(g.d30, 0)::bigint as overdue_1_30_cents,
  coalesce(g.d60, 0)::bigint as overdue_31_60_cents,
  coalesce(g.d90, 0)::bigint as overdue_61_90_cents,
  coalesce(g.older, 0)::bigint as overdue_90_plus_cents
from public.clients c
left join (
  select i.client_id, i.location_id,
    sum(i.owed_cents) as owed,
    sum(i.owed_cents) filter (where i.days_overdue > 0) as overdue,
    sum(i.owed_cents) filter (where i.days_overdue = 0) as current,
    sum(i.owed_cents) filter (where i.days_overdue between 1 and 30) as d30,
    sum(i.owed_cents) filter (where i.days_overdue between 31 and 60) as d60,
    sum(i.owed_cents) filter (where i.days_overdue between 61 and 90) as d90,
    sum(i.owed_cents) filter (where i.days_overdue > 90) as older
  from public.invoice_balances i
  where i.owed_cents > 0
  group by grouping sets ((i.client_id), (i.client_id, i.location_id))
) g on g.client_id = c.id
left join (select p.client_id, sum(p.credit_cents) as credit from public.payment_balances p group by p.client_id) cr on cr.client_id = c.id;

-- ---------------------------------------------------------------------------
-- Reading: the office only (customers come with their setting, P.6)
-- ---------------------------------------------------------------------------

alter table public.payments enable row level security;
alter table public.payment_applications enable row level security;
alter table public.payment_reversals enable row level security;
alter table public.statements enable row level security;
alter table public.statement_invoices enable row level security;
alter table public.client_billing_contacts enable row level security;

grant select on
  public.payments, public.payment_applications, public.payment_reversals, public.statements, public.statement_invoices,
  public.client_billing_contacts, public.live_payment_applications, public.payment_balances, public.invoice_balances, public.client_balances
to authenticated;

create policy "The office reads payments" on public.payments for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));
create policy "The office reads applications" on public.payment_applications for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));
create policy "The office reads reversals" on public.payment_reversals for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));
create policy "The office reads statements" on public.statements for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));
create policy "The office reads statement lines" on public.statement_invoices for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));
create policy "The office reads billing contacts" on public.client_billing_contacts for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

-- Statement files, read by the office through links the server signs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('statements', 'statements', false, 52428800, array['application/pdf', 'text/csv']);

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

-- Puts payments against invoices: rows of { payment, invoice, amount }, all of one client. Under row
-- locks on the payments and the invoices (in id order), so two people applying at once cannot make an
-- invoice owe less than nothing nor a payment give more than it has.
create function private.apply_rows(p_business uuid, p_client uuid, p_who uuid, p_via text, p_request uuid, p_rows jsonb)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  r record;
  left_on bigint;
  total bigint := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'invalid' using errcode = 'P0001'; end if;
  perform 1 from public.payments p
  where p.id in (select (x ->> 'payment')::uuid from jsonb_array_elements(p_rows) x) order by p.id for update;
  perform 1 from public.invoices i
  where i.id in (select (x ->> 'invoice')::uuid from jsonb_array_elements(p_rows) x) order by i.id for update;

  for r in select (x ->> 'payment')::uuid as payment, (x ->> 'invoice')::uuid as invoice, (x ->> 'amount')::bigint as amount
           from jsonb_array_elements(p_rows) x loop
    if r.amount is null or r.amount <= 0 then raise exception 'invalid' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.payments p where p.id = r.payment and p.business_id = p_business and p.client_id = p_client)
       or not exists (select 1 from public.invoices i where i.id = r.invoice and i.business_id = p_business and i.client_id = p_client)
    then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    -- Only an issued invoice owes; never past what it owes, nor past what the payment has left.
    select b.owed_cents into left_on from public.invoice_balances b where b.id = r.invoice;
    if left_on is null or r.amount > left_on then raise exception 'stale' using errcode = 'P0001'; end if;
    select b.credit_cents into left_on from public.payment_balances b where b.id = r.payment;
    if r.amount > left_on then raise exception 'stale' using errcode = 'P0001'; end if;
    insert into public.payment_applications (business_id, payment_id, invoice_id, amount_cents, request_id, applied_by, applied_via)
    values (p_business, r.payment, r.invoice, r.amount, p_request, p_who, p_via);
    total := total + r.amount;
  end loop;
  return total;
end;
$$;

-- Returns to credit what is applied to an invoice beyond what it may keep, the newest applications
-- first: everything on a void (keep 0), the excess on a revision below what was paid.
create function private.return_applications(p_invoice uuid, p_keep bigint, p_kind text, p_reason text, p_by uuid, p_via text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  a record;
  live bigint;
  excess bigint;
  taken bigint;
  returned bigint := 0;
begin
  select coalesce(sum(l.amount_cents), 0) into live from public.live_payment_applications l where l.invoice_id = p_invoice;
  excess := live - greatest(p_keep, 0);
  for a in select l.id, l.business_id, l.payment_id, l.amount_cents from public.live_payment_applications l
           where l.invoice_id = p_invoice and l.amount_cents > 0 order by l.applied_at desc, l.id desc loop
    exit when excess <= 0;
    taken := least(a.amount_cents, excess);
    insert into public.payment_reversals (business_id, payment_id, application_id, amount_cents, reason, kind, reversed_by, reversed_via)
    values (a.business_id, a.payment_id, a.id, taken, left(coalesce(nullif(btrim(p_reason), ''), p_kind), 280), p_kind, p_by, p_via);
    excess := excess - taken;
    returned := returned + taken;
  end loop;
  return returned;
end;
$$;

-- Records money received from a client, put against the invoices given ({ invoice, amount } rows).
-- A retry with the same request id records nothing and answers as the first time.
create function public.record_payment(
  p_user uuid, p_via text, p_business uuid, p_client uuid, p_received_on date, p_amount bigint, p_method text,
  p_reference text, p_note text, p_statement uuid, p_applications jsonb, p_request uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
  made uuid;
  applied bigint;
  batch jsonb;
begin
  select p.id into made from public.payments p where p.business_id = p_business and p.request_id = p_request;
  if made is not null then
    return (select jsonb_build_object('payment', b.id, 'credit_cents', b.credit_cents) from public.payment_balances b where b.id = made);
  end if;
  if p_amount is null or p_amount <= 0 or p_method is null or p_method = 'opening_balance'
     or p_received_on is null or p_received_on > private.business_today(p_business)
     or jsonb_typeof(coalesce(p_applications, '[]')) <> 'array'
     or (select coalesce(sum((x ->> 'amount')::bigint), 0) from jsonb_array_elements(coalesce(p_applications, '[]')) x) > p_amount
  then raise exception 'invalid' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.clients c where c.id = p_client and c.business_id = p_business)
     or (p_statement is not null and not exists (select 1 from public.statements s where s.id = p_statement and s.business_id = p_business and s.client_id = p_client))
  then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  insert into public.payments (business_id, client_id, received_on, amount_cents, method, reference, note, statement_id, request_id, recorded_by, recorded_via)
  values (p_business, p_client, p_received_on, p_amount, p_method, nullif(btrim(p_reference), ''), nullif(btrim(p_note), ''), p_statement, p_request, who, p_via)
  on conflict (business_id, request_id) do nothing
  returning id into made;
  -- Asked twice at once: the other one recorded it.
  if made is null then
    select p.id into made from public.payments p where p.business_id = p_business and p.request_id = p_request;
    return (select jsonb_build_object('payment', b.id, 'credit_cents', b.credit_cents) from public.payment_balances b where b.id = made);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('payment', made, 'invoice', x ->> 'invoice', 'amount', x -> 'amount')), '[]')
  into batch from jsonb_array_elements(coalesce(p_applications, '[]')) x;
  applied := private.apply_rows(p_business, p_client, who, p_via, p_request, batch);

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'record_payment', 'payment', made,
    jsonb_build_object('client', p_client, 'amount_cents', p_amount, 'method', p_method, 'reference', nullif(btrim(p_reference), ''),
      'received_on', p_received_on, 'applied_cents', applied, 'invoices', (select jsonb_agg(x -> 'invoice') from jsonb_array_elements(batch) x)));
  return jsonb_build_object('payment', made, 'credit_cents', p_amount - applied);
end;
$$;

-- Puts a client's credit against its invoices ({ payment, invoice, amount } rows). A retry of the
-- same batch applies nothing again.
create function public.apply_payment(p_user uuid, p_via text, p_business uuid, p_client uuid, p_applications jsonb, p_request uuid)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
  applied bigint;
begin
  if exists (select 1 from public.payment_applications a where a.business_id = p_business and a.request_id = p_request) then
    return (select sum(a.amount_cents) from public.payment_applications a where a.business_id = p_business and a.request_id = p_request);
  end if;
  if jsonb_typeof(p_applications) <> 'array' or jsonb_array_length(p_applications) = 0 then raise exception 'invalid' using errcode = 'P0001'; end if;
  applied := private.apply_rows(p_business, p_client, who, p_via, p_request, p_applications);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'apply_payment', 'client', p_client,
    jsonb_build_object('applied_cents', applied, 'applications', p_applications));
  return applied;
end;
$$;

-- Reverses a payment (a bounced check, a mistake): every application of it at once, then the
-- payment, with why. It stays, struck through; reversed again, nothing changes.
create function public.reverse_payment(p_user uuid, p_via text, p_business uuid, p_payment uuid, p_kind text, p_reason text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
  pay public.payments;
  why text := btrim(coalesce(p_reason, ''));
  returned bigint := 0;
  a record;
begin
  if p_kind not in ('bounced', 'mistake') or char_length(why) not between 1 and 280 then raise exception 'invalid' using errcode = 'P0001'; end if;
  select * into pay from public.payments p where p.id = p_payment and p.business_id = p_business for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if exists (select 1 from public.payment_reversals r where r.payment_id = pay.id and r.application_id is null) then return 0; end if;
  perform 1 from public.invoices i where i.id in (select l.invoice_id from public.payment_applications l where l.payment_id = pay.id) order by i.id for update;
  for a in select l.id, l.amount_cents from public.live_payment_applications l where l.payment_id = pay.id and l.amount_cents > 0 loop
    insert into public.payment_reversals (business_id, payment_id, application_id, amount_cents, reason, kind, reversed_by, reversed_via)
    values (p_business, pay.id, a.id, a.amount_cents, why, p_kind, who, p_via);
    returned := returned + a.amount_cents;
  end loop;
  insert into public.payment_reversals (business_id, payment_id, application_id, amount_cents, reason, kind, reversed_by, reversed_via)
  values (p_business, pay.id, null, pay.amount_cents, why, p_kind, who, p_via);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'reverse_payment', 'payment', pay.id,
    jsonb_build_object('kind', p_kind, 'reason', why, 'amount_cents', pay.amount_cents, 'unapplied_cents', returned));
  return returned;
end;
$$;

-- Takes one application off its invoice (to move it elsewhere): the money is credit again.
create function public.reverse_application(p_user uuid, p_via text, p_business uuid, p_application uuid, p_reason text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
  app public.payment_applications;
  live bigint;
  why text := btrim(coalesce(p_reason, ''));
begin
  if char_length(why) not between 1 and 280 then raise exception 'invalid' using errcode = 'P0001'; end if;
  select * into app from public.payment_applications a where a.id = p_application and a.business_id = p_business;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  perform 1 from public.payments p where p.id = app.payment_id for update;
  perform 1 from public.invoices i where i.id = app.invoice_id for update;
  select l.amount_cents into live from public.live_payment_applications l where l.id = app.id;
  if live <= 0 then return 0; end if;
  insert into public.payment_reversals (business_id, payment_id, application_id, amount_cents, reason, kind, reversed_by, reversed_via)
  values (p_business, app.payment_id, app.id, live, why, 'moved', who, p_via);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'reverse_application', 'payment', app.payment_id,
    jsonb_build_object('invoice', app.invoice_id, 'amount_cents', live, 'reason', why));
  return live;
end;
$$;

-- The opening balance: the invoices given, all dated before the date, are settled by one payment per
-- client. The same request asked again changes nothing; an invoice already settled is skipped.
create function public.set_opening_balance(p_user uuid, p_via text, p_business uuid, p_as_of date, p_invoices uuid[], p_request uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
  kept jsonb;
  c record;
  made uuid;
  done_payments integer := 0;
  done_cents bigint := 0;
begin
  select s.opening_balance into kept from public.business_settings s where s.business_id = p_business for update;
  if kept ->> 'request' = p_request::text then return kept; end if;
  if p_as_of is null or p_as_of > private.business_today(p_business) or p_invoices is null then raise exception 'invalid' using errcode = 'P0001'; end if;
  if exists (
    select 1 from unnest(p_invoices) x(id)
    left join public.invoices i on i.id = x.id and i.business_id = p_business and i.status = 'issued' and i.date < p_as_of
    where i.id is null
  ) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  perform 1 from public.invoices i where i.id = any (p_invoices) order by i.id for update;

  for c in select b.client_id, sum(b.owed_cents) as owed,
             jsonb_agg(jsonb_build_object('invoice', b.id, 'amount', b.owed_cents) order by b.date, b.number) as lines
           from public.invoice_balances b where b.id = any (p_invoices) and b.owed_cents > 0 group by b.client_id loop
    insert into public.payments (business_id, client_id, received_on, amount_cents, method, reference, request_id, recorded_by, recorded_via)
    values (p_business, c.client_id, p_as_of, c.owed, 'opening_balance', to_char(p_as_of, 'YYYY-MM-DD'),
      md5(p_request::text || c.client_id::text)::uuid, who, p_via)
    returning id into made;
    perform private.apply_rows(p_business, c.client_id, who, p_via, p_request,
      (select jsonb_agg(jsonb_set(x, '{payment}', to_jsonb(made))) from jsonb_array_elements(c.lines) x));
    done_payments := done_payments + 1;
    done_cents := done_cents + c.owed;
  end loop;

  kept := jsonb_build_object('as_of', p_as_of, 'request', p_request, 'at', now(), 'payments', done_payments, 'cents', done_cents);
  update public.business_settings s set opening_balance = kept where s.business_id = p_business;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'opening_balance', 'business', p_business, kept || jsonb_build_object('invoices', cardinality(p_invoices)));
  return kept;
end;
$$;

revoke execute on function
  private.apply_rows(uuid, uuid, uuid, text, uuid, jsonb), private.return_applications(uuid, bigint, text, text, uuid, text),
  public.record_payment(uuid, text, uuid, uuid, date, bigint, text, text, text, uuid, jsonb, uuid),
  public.apply_payment(uuid, text, uuid, uuid, jsonb, uuid),
  public.reverse_payment(uuid, text, uuid, uuid, text, text),
  public.reverse_application(uuid, text, uuid, uuid, text),
  public.set_opening_balance(uuid, text, uuid, date, uuid[], uuid)
from public, anon, authenticated;
grant execute on function
  private.apply_rows(uuid, uuid, uuid, text, uuid, jsonb), private.return_applications(uuid, bigint, text, text, uuid, text),
  public.record_payment(uuid, text, uuid, uuid, date, bigint, text, text, text, uuid, jsonb, uuid),
  public.apply_payment(uuid, text, uuid, uuid, jsonb, uuid),
  public.reverse_payment(uuid, text, uuid, uuid, text, text),
  public.reverse_application(uuid, text, uuid, uuid, text),
  public.set_opening_balance(uuid, text, uuid, date, uuid[], uuid)
to service_role;

-- ---------------------------------------------------------------------------
-- A void returns what was paid on it to credit; a revision below what was paid returns the excess
-- ---------------------------------------------------------------------------

select private.rewrite_function('public', 'correct_invoice',
  $old$    update public.invoices i set status = 'void', void_reason = why, voided_at = now(), voided_by = who where i.id = inv.id;$old$,
  $new$    update public.invoices i set status = 'void', void_reason = why, voided_at = now(), voided_by = who where i.id = inv.id;
    -- What was paid on it is the client's credit again, for the replacement.
    perform private.return_applications(inv.id, 0, 'void', why, who, p_via);$new$);

select private.rewrite_function('private', 'revise_invoice',
  $old$    pdf_path = null
  where i.id = inv.id;$old$,
  $new$    pdf_path = null
  where i.id = inv.id;
  -- Paid beyond the new total: the excess is the client's credit again.
  perform private.return_applications(inv.id,
    coalesce((select b.owed_cents from public.billable_invoices b where b.id = inv.id), 0), 'revision', p_reason, p_by, 'system');$new$);

drop function private.rewrite_function(text, text, text, text);
