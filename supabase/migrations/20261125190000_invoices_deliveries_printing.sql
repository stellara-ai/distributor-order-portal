-- Invoices, how they were delivered and signed, credit memos, and printing.

-- ---------------------------------------------------------------------------
-- Orders brought in from before the portal
-- ---------------------------------------------------------------------------

-- They were placed by nobody who signs in.
alter table public.orders alter column placed_by drop not null;
alter table public.orders drop constraint orders_source_check;
alter table public.orders add constraint orders_source_check check (source in ('tap', 'typed', 'voice', 'office', 'import'));
alter table public.orders add constraint orders_placed_by_someone check (placed_by is not null or source = 'import');

-- ---------------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------------

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  client_id uuid not null,
  location_id uuid not null,
  order_id uuid not null,
  -- With the client's prefix when the business numbers per client.
  number text not null check (number ~ '^([A-Z0-9]{1,8}-)?[0-9]{1,15}$'),
  status text not null default 'issued' check (status in ('issued', 'void')),
  revision int not null default 1 check (revision > 0),
  date date not null,
  ship_date date,
  -- Names and addresses as printed, so a later change never alters it.
  bill_to jsonb not null,
  ship_to jsonb not null,
  language text not null default 'en' check (language in ('en', 'es')),
  total_cents bigint not null check (total_cents >= 0),
  -- In the private invoices bucket; the latest revision's.
  pdf_path text,
  imported boolean not null default false,
  issued_at timestamptz not null default now(),
  -- The transaction that issued it, the only one that may write its first lines.
  issued_in xid8 not null default pg_current_xact_id(),
  issued_by uuid,
  replaces uuid,
  void_reason text check (char_length(void_reason) <= 500),
  voided_at timestamptz,
  voided_by uuid,
  check ((status = 'void') = (voided_at is not null)),
  foreign key (order_id, location_id, business_id) references public.orders (id, location_id, business_id) on delete restrict,
  foreign key (location_id, client_id, business_id) references public.locations (id, client_id, business_id) on delete restrict,
  foreign key (issued_by, business_id) references public.memberships (id, business_id) on delete restrict,
  foreign key (voided_by, business_id) references public.memberships (id, business_id) on delete restrict,
  unique (business_id, number),
  unique (id, business_id),
  unique (id, location_id, business_id),
  foreign key (replaces, business_id) references public.invoices (id, business_id) on delete restrict
);
create index on public.invoices (location_id, date desc);
create index on public.invoices (business_id, date desc);
-- An order has one invoice that counts; the ones it replaced are void.
create unique index on public.invoices (order_id) where status = 'issued';

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  invoice_id uuid not null,
  location_id uuid not null,
  position int not null check (position >= 0),
  order_item_id uuid references public.order_items (id) on delete restrict,
  product_id uuid,
  item_code text not null default '',
  description text not null check (char_length(description) between 1 and 200),
  unit text not null default '',
  quantity int not null check (quantity > 0),
  unit_price_cents int not null check (unit_price_cents >= 0),
  amount_cents bigint not null check (amount_cents >= 0),
  -- Price times quantity, to the nearest cent, as `lineAmount` rounds it.
  check (amount_cents = (unit_price_cents::bigint * quantity + 500) / 1000),
  foreign key (invoice_id, location_id, business_id) references public.invoices (id, location_id, business_id) on delete restrict,
  foreign key (product_id, business_id) references public.products (id, business_id) on delete restrict,
  unique (id, invoice_id),
  unique (invoice_id, position)
);
create index on public.invoice_items (product_id);
create index on public.invoice_items (location_id);
create index on public.invoice_items (order_item_id);

-- Every version issued under one number, kept whole before the next replaces it.
create table public.invoice_revisions (
  invoice_id uuid not null,
  revision int not null check (revision > 0),
  business_id uuid not null,
  contents jsonb not null,
  pdf_path text,
  reason text not null default '' check (char_length(reason) <= 500),
  replaced_at timestamptz not null default now(),
  replaced_by uuid,
  primary key (invoice_id, revision),
  foreign key (invoice_id, business_id) references public.invoices (id, business_id) on delete restrict,
  foreign key (replaced_by, business_id) references public.memberships (id, business_id) on delete restrict
);

-- One row for every press of Invoice, with when it was taken back and what it issued.
create table public.order_confirmations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  order_id uuid not null,
  confirmed_by uuid,
  confirmed_at timestamptz not null default now(),
  undone_at timestamptz,
  invoice_id uuid,
  check (undone_at is null or invoice_id is null),
  foreign key (order_id, business_id) references public.orders (id, business_id) on delete restrict,
  foreign key (confirmed_by, business_id) references public.memberships (id, business_id) on delete restrict,
  foreign key (invoice_id, business_id) references public.invoices (id, business_id) on delete restrict
);
create index on public.order_confirmations (order_id);
-- What still waits for its time to undo to pass, or for a price.
create index on public.order_confirmations (confirmed_at) where undone_at is null and invoice_id is null;

-- ---------------------------------------------------------------------------
-- Numbers: given out one at a time, never twice and never skipped
-- ---------------------------------------------------------------------------

-- Locks the counter until the transaction that uses the number ends; if it fails, the number is not used.
create function private.next_invoice_number(for_business uuid, for_client uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  mode text;
  given bigint;
  prefix text;
begin
  select s.numbering into mode from public.business_settings s where s.business_id = for_business;
  if mode = 'per_client' then
    update public.client_settings s set next_invoice_number = s.next_invoice_number + 1
    where s.business_id = for_business and s.client_id = for_client
    returning s.next_invoice_number - 1, s.invoice_prefix into given, prefix;
    if given is null or prefix is null then raise exception 'numbering_not_set' using errcode = 'P0001'; end if;
    return prefix || '-' || given;
  end if;
  update public.business_settings s set next_invoice_number = s.next_invoice_number + 1
  where s.business_id = for_business
  returning s.next_invoice_number - 1 into given;
  if given is null then raise exception 'numbering_not_set' using errcode = 'P0001'; end if;
  return given::text;
end;
$$;

-- An issued invoice is locked. It may become void, be given its PDF, or move to its next
-- revision after the current one is kept; its number, order and place never change.
create function private.keep_invoice_locked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  if (new.id, new.business_id, new.client_id, new.location_id, new.order_id, new.number, new.issued_at, new.issued_in, new.imported)
     is distinct from (old.id, old.business_id, old.client_id, old.location_id, old.order_id, old.number, old.issued_at, old.issued_in, old.imported)
  then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  if old.status = 'void' and new is distinct from old then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  if (new.date, new.ship_date, new.bill_to, new.ship_to, new.language, new.total_cents, new.revision)
     is distinct from (old.date, old.ship_date, old.bill_to, old.ship_to, old.language, old.total_cents, old.revision)
  then
    if new.revision <> old.revision + 1
       or not exists (select 1 from public.invoice_revisions r where r.invoice_id = old.id and r.revision = old.revision)
    then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  end if;
  return new;
end;
$$;
create trigger keep_invoice_locked before update or delete on public.invoices
for each row execute function private.keep_invoice_locked();

-- Its lines are written with it, or after its current revision is kept to replace them.
create function private.keep_invoice_lines_locked()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  invoice public.invoices;
begin
  select * into invoice from public.invoices i where i.id = coalesce(new.invoice_id, old.invoice_id);
  if invoice.status = 'void' then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  if tg_op = 'INSERT' and invoice.issued_in = pg_current_xact_id() and invoice.revision = 1 then return new; end if;
  if exists (select 1 from public.invoice_revisions r where r.invoice_id = invoice.id and r.revision = invoice.revision) then
    return coalesce(new, old);
  end if;
  raise exception 'invoice_locked' using errcode = 'P0001';
end;
$$;
create trigger keep_invoice_lines_locked before insert or update or delete on public.invoice_items
for each row execute function private.keep_invoice_lines_locked();

revoke update, delete, truncate on public.invoice_revisions from service_role;
revoke truncate on public.invoices, public.invoice_items from service_role;

-- ---------------------------------------------------------------------------
-- Deliveries and signatures
-- ---------------------------------------------------------------------------

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  location_id uuid not null,
  order_id uuid not null,
  invoice_id uuid not null,
  outcome text not null check (outcome in ('all_received', 'exceptions', 'not_checked', 'signed_on_paper')),
  check_mode text check (check_mode in ('skipped', 'one_by_one', 'select_all')),
  signer_contact_id uuid,
  signer_name text check (char_length(signer_name) between 1 and 80),
  -- In the private delivery-proofs bucket.
  signature_path text,
  photo_path text,
  recorded_by uuid not null,
  -- When it was signed on the device, which may be without signal, and when it reached the server.
  signed_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  submit_key uuid not null unique,
  check (outcome = 'signed_on_paper' or (signer_name is not null and signature_path is not null)),
  foreign key (order_id, location_id, business_id) references public.orders (id, location_id, business_id) on delete restrict,
  foreign key (invoice_id, location_id, business_id) references public.invoices (id, location_id, business_id) on delete restrict,
  foreign key (signer_contact_id, business_id) references public.location_contacts (id, business_id) on delete restrict,
  foreign key (recorded_by, business_id) references public.memberships (id, business_id) on delete restrict,
  unique (id, invoice_id),
  unique (id, location_id, business_id)
);
create unique index on public.deliveries (order_id);
create index on public.deliveries (invoice_id);
create index on public.deliveries (location_id);

-- Only the lines that did not arrive whole; the rest arrived.
create table public.delivery_items (
  delivery_id uuid not null,
  invoice_item_id uuid not null,
  invoice_id uuid not null,
  business_id uuid not null,
  location_id uuid not null,
  problem text not null check (problem in ('short', 'damaged', 'refused')),
  delivered_quantity int not null default 0 check (delivered_quantity >= 0),
  reason text not null default '' check (char_length(reason) <= 200),
  primary key (delivery_id, invoice_item_id),
  check (problem = 'short' or delivered_quantity = 0),
  foreign key (delivery_id, invoice_id) references public.deliveries (id, invoice_id) on delete restrict,
  foreign key (delivery_id, location_id, business_id) references public.deliveries (id, location_id, business_id) on delete restrict,
  foreign key (invoice_item_id, invoice_id) references public.invoice_items (id, invoice_id) on delete restrict
);

-- What the office should look at after a delivery.
create table public.office_alerts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  kind text not null check (kind in ('new_signer', 'not_checked', 'delivery_problems', 'print_failed')),
  order_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid,
  foreign key (order_id, business_id) references public.orders (id, business_id) on delete restrict,
  foreign key (resolved_by, business_id) references public.memberships (id, business_id) on delete restrict
);
create index on public.office_alerts (business_id) where resolved_at is null;

-- ---------------------------------------------------------------------------
-- Credit memos: tables only; issuing them comes in phase 3
-- ---------------------------------------------------------------------------

create table public.credit_memos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  location_id uuid not null,
  invoice_id uuid not null,
  number text not null check (number ~ '^CM-[0-9]{1,15}$'),
  status text not null default 'issued' check (status in ('draft', 'issued', 'void')),
  memo text not null default '' check (char_length(memo) <= 500),
  total_cents bigint not null check (total_cents > 0),
  source text not null check (source in ('office', 'driver', 'client_request', 'assistant')),
  issued_by uuid,
  created_at timestamptz not null default now(),
  pdf_path text,
  foreign key (invoice_id, location_id, business_id) references public.invoices (id, location_id, business_id) on delete restrict,
  foreign key (issued_by, business_id) references public.memberships (id, business_id) on delete restrict,
  unique (business_id, number),
  unique (id, invoice_id)
);
create index on public.credit_memos (invoice_id);
create index on public.credit_memos (location_id);

create table public.credit_memo_items (
  credit_memo_id uuid not null,
  invoice_item_id uuid not null,
  invoice_id uuid not null,
  business_id uuid not null references public.businesses (id) on delete restrict,
  location_id uuid not null,
  quantity int not null check (quantity > 0),
  unit_price_cents int not null check (unit_price_cents >= 0),
  reason text not null check (reason in ('short', 'damaged', 'refused', 'price')),
  primary key (credit_memo_id, invoice_item_id),
  foreign key (credit_memo_id, invoice_id) references public.credit_memos (id, invoice_id) on delete restrict,
  foreign key (invoice_item_id, invoice_id) references public.invoice_items (id, invoice_id) on delete restrict
);

-- What is owed. Every balance, report and statement reads this, under the reader's own rights.
create view public.billable_invoices with (security_invoker = true) as
select i.id, i.business_id, i.client_id, i.location_id, i.order_id, i.number, i.revision, i.date, i.total_cents,
  coalesce(c.credited_cents, 0)::bigint as credited_cents,
  (i.total_cents - coalesce(c.credited_cents, 0))::bigint as owed_cents
from public.invoices i
left join (
  select m.invoice_id, sum(m.total_cents) as credited_cents from public.credit_memos m where m.status = 'issued' group by m.invoice_id
) c on c.invoice_id = i.id
where i.status = 'issued';

-- ---------------------------------------------------------------------------
-- Printing: each printer has its own email address
-- ---------------------------------------------------------------------------

create table public.printers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 40),
  email text not null check (email ~ '^[^@[:space:]]+@[^@[:space:]]+$' and char_length(email) <= 254),
  -- Where invoices go by themselves when the business prints automatically.
  is_default boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (active or not is_default),
  unique (id, business_id)
);
create unique index on public.printers (business_id) where is_default;
create unique index on public.printers (business_id, lower(name)) where active;

-- Sent means the email was accepted. Nothing tells us whether paper came out.
create table public.print_jobs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  invoice_id uuid not null,
  printer_id uuid not null,
  revision int not null check (revision > 0),
  automatic boolean not null default false,
  requested_by uuid,
  submit_key uuid not null unique,
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed')),
  attempts int not null default 0 check (attempts >= 0),
  error text check (char_length(error) <= 500),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  check ((status = 'sent') = (sent_at is not null)),
  foreign key (invoice_id, business_id) references public.invoices (id, business_id) on delete restrict,
  foreign key (printer_id, business_id) references public.printers (id, business_id) on delete restrict,
  foreign key (requested_by, business_id) references public.memberships (id, business_id) on delete restrict
);
create index on public.print_jobs (invoice_id);
create index on public.print_jobs (printer_id);
create index on public.print_jobs (created_at) where status in ('waiting', 'sending');
-- A revision prints by itself once.
create unique index on public.print_jobs (invoice_id, revision) where automatic;

-- ---------------------------------------------------------------------------
-- Files: private, under the business's id and then the location's
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('invoices', 'invoices', false, 5242880, array['application/pdf']),
  ('delivery-proofs', 'delivery-proofs', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/heic']);

create policy "Staff read invoices and signatures, a client's user those of their locations" on storage.objects for select to authenticated
using (
  bucket_id in ('invoices', 'delivery-proofs')
  and (
    (storage.foldername(name))[1] in (select id::text from private.my_businesses('{admin,driver}') as id)
    or (storage.foldername(name))[2] in (select id::text from private.my_locations() as id)
  )
);

-- ---------------------------------------------------------------------------
-- Policies: reading only
-- ---------------------------------------------------------------------------

revoke execute on function private.next_invoice_number(uuid, uuid), private.keep_invoice_locked(), private.keep_invoice_lines_locked() from public, anon, authenticated;
grant execute on function private.next_invoice_number(uuid, uuid) to service_role;

grant select on
  public.invoices, public.invoice_items, public.invoice_revisions, public.order_confirmations, public.deliveries,
  public.delivery_items, public.office_alerts, public.credit_memos, public.credit_memo_items, public.billable_invoices,
  public.printers, public.print_jobs
to authenticated;

create policy "Staff read every invoice, a client's user those of their locations" on public.invoices for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')) or location_id in (select private.my_locations()));

create policy "Staff read every invoice line, a client's user those of their locations" on public.invoice_items for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')) or location_id in (select private.my_locations()));

create policy "The office reads earlier versions" on public.invoice_revisions for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

create policy "The office reads confirmations" on public.order_confirmations for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

create policy "Staff read every delivery, a client's user those of their locations" on public.deliveries for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')) or location_id in (select private.my_locations()));

create policy "Staff read delivery problems, a client's user those of their locations" on public.delivery_items for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')) or location_id in (select private.my_locations()));

create policy "The office reads its alerts" on public.office_alerts for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

-- A client's user sees a credit only once it is issued.
create policy "The office reads credit memos, a client's user issued ones" on public.credit_memos for select to authenticated
using (
  business_id in (select private.my_businesses('{admin}'))
  or (status = 'issued' and location_id in (select private.my_locations()))
);

create policy "Credit lines are read with their memo" on public.credit_memo_items for select to authenticated
using (credit_memo_id in (select m.id from public.credit_memos m));

create policy "The office reads its printers" on public.printers for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

create policy "The office reads print jobs" on public.print_jobs for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));
