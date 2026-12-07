-- Payments P.6 (payments-spec.md, section 9): a receipt to the client's billing contacts when a
-- payment is recorded, and a short correction when a receipted payment is reversed.
-- Each email waits in payment_receipts, one row per address, and the statement worker sends it with
-- the business's own email sender. A receipt waits out the office's Undo (two minutes) first: a
-- payment undone in that time sends nothing. Opening balance payments send none. Each address is
-- tried three times at most. The worker is woken for a receipt due as for a statement.

create table public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  payment_id uuid not null,
  kind text not null check (kind in ('receipt', 'correction')),
  email text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  error text check (char_length(error) <= 500),
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sending_at timestamptz,
  sent_at timestamptz,
  foreign key (payment_id, business_id) references public.payments (id, business_id),
  unique (payment_id, kind, email)
);
create index payment_receipts_due on public.payment_receipts (due_at) where status in ('waiting', 'sending');

alter table public.payment_receipts enable row level security;
grant select on public.payment_receipts to authenticated;
grant select, insert, update on public.payment_receipts to service_role;
revoke delete, truncate on public.payment_receipts from service_role;
create policy "The office reads payment receipts" on public.payment_receipts for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

-- Whether a client's billing contacts get receipts: its own setting, else the business's (on).
create function private.receipts_on(p_business uuid, p_client uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select (s.payments ->> 'receipts')::boolean from public.client_settings s
     where s.client_id = p_client and jsonb_typeof(s.payments -> 'receipts') = 'boolean'),
    (select (s.payments ->> 'receipts')::boolean from public.business_settings s
     where s.business_id = p_business and jsonb_typeof(s.payments -> 'receipts') = 'boolean'),
    true)
$$;

-- A payment recorded: one receipt per billing contact who receives them, due once Undo has passed.
create function private.queue_receipts()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.method = 'opening_balance' or not private.receipts_on(new.business_id, new.client_id) then return null; end if;
  insert into public.payment_receipts (business_id, payment_id, kind, email, due_at)
  select new.business_id, new.id, 'receipt', lower(c.email), now() + interval '150 seconds'
  from public.client_billing_contacts c
  where c.client_id = new.client_id and c.business_id = new.business_id and c.active and c.receives_receipts
  on conflict do nothing;
  return null;
end;
$$;
create trigger queue_receipts after insert on public.payments for each row execute function private.queue_receipts();

-- A whole payment reversed: a receipt not yet sent is not sent; where one went, a correction follows.
create function private.queue_receipt_corrections()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.application_id is not null then return null; end if;
  update public.payment_receipts r set status = 'skipped'
  where r.payment_id = new.payment_id and r.kind = 'receipt' and r.status = 'waiting';
  insert into public.payment_receipts (business_id, payment_id, kind, email)
  select r.business_id, r.payment_id, 'correction', r.email from public.payment_receipts r
  where r.payment_id = new.payment_id and r.kind = 'receipt' and r.status in ('sending', 'sent')
  on conflict do nothing;
  return null;
end;
$$;
create trigger queue_receipt_corrections after insert on public.payment_reversals for each row execute function private.queue_receipt_corrections();

-- Takes the receipts due, for this run only; one left sending ten minutes is counted as failed.
create function public.claim_payment_receipts(p_limit integer)
returns setof public.payment_receipts
language plpgsql
set search_path = ''
as $$
begin
  update public.payment_receipts r set status = 'failed', error = 'Not known whether it was sent'
  where r.status = 'sending' and r.sending_at < now() - interval '10 minutes';
  return query
  update public.payment_receipts r set status = 'sending', attempts = r.attempts + 1, sending_at = now()
  where r.id in (
    select w.id from public.payment_receipts w
    where w.status = 'waiting' and w.due_at <= now()
    order by w.due_at limit p_limit
    for update skip locked)
  returning r.*;
end;
$$;

-- One address's answer: sent, or tried again in five minutes, three tries at most.
create function public.finish_payment_receipt(p_receipt uuid, p_ok boolean, p_error text)
returns void
language sql
set search_path = ''
as $$
  update public.payment_receipts r set
    status = case when p_ok then 'sent' when r.attempts < 3 then 'waiting' else 'failed' end,
    error = case when p_ok then null else left(coalesce(p_error, 'not sent'), 500) end,
    sent_at = case when p_ok then now() end,
    due_at = case when p_ok then r.due_at else now() + interval '5 minutes' end
  where r.id = p_receipt and r.status = 'sending'
$$;

-- What a receipt's email says, from the database: the payment, the invoices it paid (by number,
-- oldest first; for a correction, those it had paid), what of it is credit, and what the client owes now.
create function public.payment_receipt_facts(p_receipt uuid)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'businessId', r.business_id,
    'kind', r.kind,
    'language', coalesce(c.document_language, b.default_document_language, 'en'),
    'business', b.name,
    'client', c.name,
    'receivedOn', p.received_on,
    'amountCents', p.amount_cents,
    'method', p.method,
    'reference', p.reference,
    'invoices', coalesce((
      select jsonb_agg(i.number order by i.date, i.number)
      from (select distinct v.id, v.number, v.date from public.payment_applications a join public.invoices v on v.id = a.invoice_id
            where a.payment_id = p.id
              and (r.kind = 'correction' or not exists (select 1 from public.payment_reversals x where x.application_id = a.id))) i), '[]'::jsonb),
    'creditCents', coalesce(pb.credit_cents, 0),
    'owedCents', coalesce((select sum(ib.owed_cents) from public.invoice_balances ib where ib.client_id = p.client_id and ib.owed_cents > 0), 0),
    'reversal', (select x.kind from public.payment_reversals x where x.payment_id = p.id and x.application_id is null order by x.reversed_at limit 1))
  from public.payment_receipts r
  join public.payments p on p.id = r.payment_id
  join public.clients c on c.id = p.client_id
  join public.businesses b on b.id = r.business_id
  left join public.payment_balances pb on pb.id = p.id
  where r.id = p_receipt
$$;

revoke execute on function
  private.receipts_on(uuid, uuid),
  private.queue_receipts(),
  private.queue_receipt_corrections(),
  public.claim_payment_receipts(integer),
  public.finish_payment_receipt(uuid, boolean, text),
  public.payment_receipt_facts(uuid)
from public, anon, authenticated;
grant execute on function
  public.claim_payment_receipts(integer),
  public.finish_payment_receipt(uuid, boolean, text),
  public.payment_receipt_facts(uuid)
to service_role;

-- The statement worker sends receipts too: woken when one is due.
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
  $old$     and not exists (select 1 from public.statement_sends d where d.status = 'waiting')$old$,
  $new$     and not exists (select 1 from public.statement_sends d where d.status = 'waiting')
     and not exists (select 1 from public.payment_receipts r where r.status = 'waiting' and r.due_at <= now())$new$);

drop function private.rewrite_function(text, text, text, text);
