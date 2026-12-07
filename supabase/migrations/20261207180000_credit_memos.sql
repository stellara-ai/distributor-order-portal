-- Credit memos (owner, 2026-12-07): the office credits part of a delivered invoice (items short,
-- damaged or refused, or a price charged too high) without changing the invoice. A delivered invoice
-- is final, so a memo is the only way to lower what it owes; before delivery the office corrects the
-- invoice instead. Prices come from the invoice's own lines. A memo on an invoice already paid makes
-- what was paid beyond what it now owes the client's credit. A memo is never changed: a wrong one is
-- voided with a reason, and the invoice owes again (the credit it made stays credit).
-- Each memo is emailed to the client's billing contacts who get receipts, as a receipt is, after the
-- same two minutes; a memo voided in that time sends nothing, one voided later sends a short notice.

alter table public.credit_memos
  add column request_id uuid,
  add column void_reason text check (char_length(void_reason) between 1 and 280),
  add column voided_by uuid references public.memberships (id),
  add column voided_at timestamptz,
  add constraint credit_memo_void_whole check ((status = 'void') = (voided_at is not null and void_reason is not null));
create unique index credit_memos_request on public.credit_memos (business_id, request_id) where request_id is not null;

alter table public.payment_reversals drop constraint payment_reversals_kind_check;
alter table public.payment_reversals add constraint payment_reversals_kind_check
  check (kind in ('bounced', 'mistake', 'moved', 'void', 'revision', 'credit_memo'));

-- A memo and its lines are never changed or taken away; issued, it may only be voided.
create function private.keep_credit_memos() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then raise exception 'money_locked' using errcode = 'P0001'; end if;
  if old.status = 'issued' and new.status = 'void'
     and (new.id, new.business_id, new.location_id, new.invoice_id, new.number, new.memo, new.total_cents, new.source, new.issued_by, new.created_at, new.request_id)
       is not distinct from (old.id, old.business_id, old.location_id, old.invoice_id, old.number, old.memo, old.total_cents, old.source, old.issued_by, old.created_at, old.request_id)
  then return new; end if;
  -- Its file, once drawn, may be noted.
  if old.pdf_path is null
     and (to_jsonb(new) - 'pdf_path') = (to_jsonb(old) - 'pdf_path')
  then return new; end if;
  raise exception 'money_locked' using errcode = 'P0001';
end;
$$;
create trigger keep_credit_memos before update or delete on public.credit_memos
for each row execute function private.keep_credit_memos();
create trigger keep_money_unchanged before update or delete on public.credit_memo_items
for each row execute function private.keep_money_unchanged();
revoke delete, truncate on public.credit_memos, public.credit_memo_items from service_role;

-- ---------------------------------------------------------------------------
-- Issuing and voiding
-- ---------------------------------------------------------------------------

-- Issues a credit memo on a delivered invoice. Lines are { item, quantity, reason, price }: the
-- invoice line, the quantity in thousandths, short, damaged, refused or price, and for a price the
-- unit price it should have been (the credit per unit is what was charged less that). Under a lock on
-- the invoice: no line is credited for more than it was invoiced, in quantity or in money, counting
-- memos issued before. The same request id asked again issues nothing and answers as the first time.
create function public.issue_credit_memo(
  p_user uuid, p_via text, p_business uuid, p_invoice uuid, p_lines jsonb, p_memo text, p_request uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
  inv record;
  r record;
  item record;
  earlier_quantity bigint;
  earlier_cents bigint;
  per_unit bigint;
  cents bigint;
  total bigint := 0;
  planned jsonb := '[]';
  made uuid;
  number text;
  owes bigint;
  returned bigint;
begin
  select m.id into made from public.credit_memos m where m.business_id = p_business and m.request_id = p_request;
  if made is not null then
    return (select jsonb_build_object('memo', m.id, 'number', m.number, 'total_cents', m.total_cents, 'returned_cents', 0)
            from public.credit_memos m where m.id = made);
  end if;
  if p_request is null or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0
     or char_length(coalesce(p_memo, '')) > 500
     or (select count(*) from jsonb_array_elements(p_lines) x) <> (select count(distinct x ->> 'item') from jsonb_array_elements(p_lines) x)
  then raise exception 'invalid' using errcode = 'P0001'; end if;

  select i.id, i.location_id, i.client_id, i.number, i.status, o.status as order_status into inv
  from public.invoices i join public.orders o on o.id = i.order_id
  where i.id = p_invoice and i.business_id = p_business
  for update of i;
  if inv.id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Only an issued invoice whose order was delivered: before that, the invoice is corrected instead.
  if inv.status <> 'issued' or inv.order_status <> 'delivered' then raise exception 'closed' using errcode = 'P0001'; end if;

  for r in select (x ->> 'item')::uuid as item, (x ->> 'quantity')::bigint as quantity, x ->> 'reason' as reason,
             (x ->> 'price')::bigint as price
           from jsonb_array_elements(p_lines) x loop
    select it.id, it.quantity, it.unit_price_cents, it.amount_cents into item
    from public.invoice_items it where it.id = r.item and it.invoice_id = inv.id;
    if item.id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.quantity is null or r.quantity <= 0 or r.quantity > item.quantity
       or r.reason is null or r.reason not in ('short', 'damaged', 'refused', 'price')
       or (r.reason = 'price' and (r.price is null or r.price < 0 or r.price >= item.unit_price_cents))
       or (r.reason <> 'price' and r.price is not null)
    then raise exception 'invalid' using errcode = 'P0001'; end if;

    -- What memos issued before took off this line: quantity not delivered, and money. More than is
    -- left means another memo was issued meanwhile.
    select coalesce(sum(c.quantity) filter (where c.reason <> 'price'), 0),
           coalesce(sum((c.unit_price_cents::bigint * c.quantity + 500) / 1000), 0)
    into earlier_quantity, earlier_cents
    from public.credit_memo_items c join public.credit_memos m on m.id = c.credit_memo_id
    where c.invoice_item_id = item.id and m.status = 'issued';
    if r.quantity > item.quantity - earlier_quantity then raise exception 'stale' using errcode = 'P0001'; end if;

    per_unit := case when r.reason = 'price' then item.unit_price_cents - r.price else item.unit_price_cents end;
    cents := (per_unit * r.quantity + 500) / 1000;
    if cents <= 0 then raise exception 'invalid' using errcode = 'P0001'; end if;
    if earlier_cents + cents > item.amount_cents then raise exception 'stale' using errcode = 'P0001'; end if;
    planned := planned || jsonb_build_object('item', item.id, 'quantity', r.quantity, 'per_unit', per_unit, 'reason', r.reason);
    total := total + cents;
  end loop;

  update public.business_settings s set next_credit_memo_number = s.next_credit_memo_number + 1
  where s.business_id = p_business returning 'CM-' || (s.next_credit_memo_number - 1) into number;
  if number is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.credit_memos (business_id, location_id, invoice_id, number, status, memo, total_cents, source, issued_by, request_id)
  values (p_business, inv.location_id, inv.id, number, 'issued', coalesce(btrim(p_memo), ''), total,
    case when p_via = 'portal' then 'office' else 'assistant' end, who, p_request)
  returning id into made;
  insert into public.credit_memo_items (credit_memo_id, invoice_item_id, invoice_id, business_id, location_id, quantity, unit_price_cents, reason)
  select made, (x ->> 'item')::uuid, inv.id, p_business, inv.location_id, (x ->> 'quantity')::int, (x ->> 'per_unit')::int, x ->> 'reason'
  from jsonb_array_elements(planned) x;

  -- Paid beyond what it now owes: the excess is the client's credit again.
  select b.owed_cents into owes from public.billable_invoices b where b.id = inv.id;
  returned := private.return_applications(inv.id, owes, 'credit_memo', 'Credit memo ' || number, who, p_via);

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'issue_credit_memo', 'credit_memo', made,
    jsonb_build_object('invoice', inv.id, 'invoice_number', inv.number, 'number', number, 'total_cents', total,
      'returned_cents', returned, 'lines', p_lines, 'memo', nullif(btrim(p_memo), '')));
  return jsonb_build_object('memo', made, 'number', number, 'total_cents', total, 'returned_cents', returned);
end;
$$;

-- Voids an issued memo, with why: the invoice owes its credit again; credit the memo made stays the
-- client's. Voided already, nothing changes.
create function public.void_credit_memo(p_user uuid, p_via text, p_business uuid, p_memo uuid, p_reason text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
  why text := nullif(btrim(p_reason), '');
  memo record;
begin
  if why is null or char_length(why) > 280 then raise exception 'invalid' using errcode = 'P0001'; end if;
  select m.id, m.status, m.number, m.invoice_id, m.total_cents into memo
  from public.credit_memos m where m.id = p_memo and m.business_id = p_business;
  if memo.id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  perform 1 from public.invoices i where i.id = memo.invoice_id for update;
  select m.id, m.status, m.number, m.invoice_id, m.total_cents into memo from public.credit_memos m where m.id = p_memo for update;
  if memo.status = 'void' then return jsonb_build_object('memo', memo.id, 'number', memo.number, 'voided', false); end if;
  if memo.status <> 'issued' then raise exception 'closed' using errcode = 'P0001'; end if;
  update public.credit_memos m set status = 'void', void_reason = why, voided_by = who, voided_at = now() where m.id = memo.id;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'void_credit_memo', 'credit_memo', memo.id,
    jsonb_build_object('invoice', memo.invoice_id, 'number', memo.number, 'total_cents', memo.total_cents, 'reason', why));
  return jsonb_build_object('memo', memo.id, 'number', memo.number, 'voided', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- The email to the client's billing contacts
-- ---------------------------------------------------------------------------

create table public.credit_memo_notices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  credit_memo_id uuid not null references public.credit_memos (id) on delete restrict,
  kind text not null check (kind in ('memo', 'void')),
  email text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  error text check (char_length(error) <= 500),
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sending_at timestamptz,
  sent_at timestamptz,
  unique (credit_memo_id, kind, email)
);
create index credit_memo_notices_due on public.credit_memo_notices (due_at) where status in ('waiting', 'sending');

alter table public.credit_memo_notices enable row level security;
grant select on public.credit_memo_notices to authenticated;
grant select, insert, update on public.credit_memo_notices to service_role;
revoke delete, truncate on public.credit_memo_notices from service_role;
create policy "The office reads credit memo notices" on public.credit_memo_notices for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

-- A memo issued: one email per billing contact who gets receipts, once two minutes have passed.
create function private.queue_credit_memo_notices()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  client uuid := (select i.client_id from public.invoices i where i.id = new.invoice_id);
begin
  if tg_op = 'INSERT' then
    if new.status <> 'issued' or not private.receipts_on(new.business_id, client) then return null; end if;
    insert into public.credit_memo_notices (business_id, credit_memo_id, kind, email, due_at)
    select new.business_id, new.id, 'memo', lower(c.email), now() + interval '150 seconds'
    from public.client_billing_contacts c
    where c.client_id = client and c.business_id = new.business_id and c.active and c.receives_receipts
    on conflict do nothing;
  elsif old.status = 'issued' and new.status = 'void' then
    -- Voided: an email not yet sent is not sent; where one went, a short notice follows.
    update public.credit_memo_notices n set status = 'skipped'
    where n.credit_memo_id = new.id and n.kind = 'memo' and n.status = 'waiting';
    insert into public.credit_memo_notices (business_id, credit_memo_id, kind, email)
    select n.business_id, n.credit_memo_id, 'void', n.email from public.credit_memo_notices n
    where n.credit_memo_id = new.id and n.kind = 'memo' and n.status in ('sending', 'sent')
    on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger queue_credit_memo_notices after insert or update of status on public.credit_memos
for each row execute function private.queue_credit_memo_notices();

-- Takes the notices due, for this run only; one left sending ten minutes is counted as failed.
create function public.claim_credit_memo_notices(p_limit integer)
returns setof public.credit_memo_notices
language plpgsql
set search_path = ''
as $$
begin
  update public.credit_memo_notices n set status = 'failed', error = 'Not known whether it was sent'
  where n.status = 'sending' and n.sending_at < now() - interval '10 minutes';
  return query
  update public.credit_memo_notices n set status = 'sending', attempts = n.attempts + 1, sending_at = now()
  where n.id in (
    select w.id from public.credit_memo_notices w
    where w.status = 'waiting' and w.due_at <= now()
    order by w.due_at limit p_limit
    for update skip locked)
  returning n.*;
end;
$$;

-- One address's answer: sent, or tried again in five minutes, three tries at most.
create function public.finish_credit_memo_notice(p_notice uuid, p_ok boolean, p_error text)
returns void
language sql
set search_path = ''
as $$
  update public.credit_memo_notices n set
    status = case when p_ok then 'sent' when n.attempts < 3 then 'waiting' else 'failed' end,
    error = case when p_ok then null else left(coalesce(p_error, 'not sent'), 500) end,
    sent_at = case when p_ok then now() end,
    due_at = case when p_ok then n.due_at else now() + interval '5 minutes' end
  where n.id = p_notice and n.status = 'sending'
$$;

-- What the email says, from the database: the memo, its invoice, its lines (as invoiced, in the
-- invoice's order), what the invoice owes now, and the client's credit.
create function public.credit_memo_notice_facts(p_notice uuid)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'businessId', n.business_id,
    'kind', n.kind,
    'language', coalesce(c.document_language, b.default_document_language, 'en'),
    'business', b.name,
    'client', c.name,
    'location', l.name,
    'number', m.number,
    'issuedOn', (m.created_at at time zone b.time_zone)::date,
    'invoice', i.number,
    'invoiceDate', i.date,
    'totalCents', m.total_cents,
    'memo', nullif(m.memo, ''),
    'voidReason', m.void_reason,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'description', it.description, 'unit', it.unit, 'quantity', ci.quantity, 'reason', ci.reason,
        'amountCents', (ci.unit_price_cents::bigint * ci.quantity + 500) / 1000) order by it.position)
      from public.credit_memo_items ci join public.invoice_items it on it.id = ci.invoice_item_id
      where ci.credit_memo_id = m.id), '[]'::jsonb),
    'invoiceOwedCents', coalesce((select ib.owed_cents from public.invoice_balances ib where ib.id = i.id), 0),
    'creditCents', coalesce((select sum(pb.credit_cents) from public.payment_balances pb where pb.client_id = i.client_id), 0))
  from public.credit_memo_notices n
  join public.credit_memos m on m.id = n.credit_memo_id
  join public.invoices i on i.id = m.invoice_id
  join public.clients c on c.id = i.client_id
  join public.locations l on l.id = m.location_id
  join public.businesses b on b.id = n.business_id
  where n.id = p_notice
$$;

revoke execute on function
  private.keep_credit_memos(),
  private.queue_credit_memo_notices(),
  public.issue_credit_memo(uuid, text, uuid, uuid, jsonb, text, uuid),
  public.void_credit_memo(uuid, text, uuid, uuid, text),
  public.claim_credit_memo_notices(integer),
  public.finish_credit_memo_notice(uuid, boolean, text),
  public.credit_memo_notice_facts(uuid)
from public, anon, authenticated;
grant execute on function
  public.issue_credit_memo(uuid, text, uuid, uuid, jsonb, text, uuid),
  public.void_credit_memo(uuid, text, uuid, uuid, text),
  public.claim_credit_memo_notices(integer),
  public.finish_credit_memo_notice(uuid, boolean, text),
  public.credit_memo_notice_facts(uuid)
to service_role;

-- The statement worker sends these too: woken when one is due.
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

select private.rewrite_function('private', 'wake_statement_worker',
  $old$     and not exists (select 1 from public.payment_receipts r where r.status = 'waiting' and r.due_at <= now())$old$,
  $new$     and not exists (select 1 from public.payment_receipts r where r.status = 'waiting' and r.due_at <= now())
     and not exists (select 1 from public.credit_memo_notices n where n.status = 'waiting' and n.due_at <= now())$new$);

drop function private.rewrite_function(text, text, text, text);
