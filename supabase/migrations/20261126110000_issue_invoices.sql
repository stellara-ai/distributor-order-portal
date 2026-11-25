-- An invoiced order becomes an issued invoice when its time to undo has passed, whether or not
-- anyone has the app open: a number, the lines as they are then, and, where the business prints
-- automatically, a job for its default printer.

-- ---------------------------------------------------------------------------
-- Issuing
-- ---------------------------------------------------------------------------

-- What is ready: the time to undo has passed and everything sent has a price. `UNDO_MS` in
-- `core/orderStatus.ts` is the same two minutes.
create function public.due_confirmations()
returns table (confirmation_id uuid)
language sql stable
set search_path = ''
as $$
  select c.id
  from public.order_confirmations c
  join public.orders o on o.id = c.order_id
  join public.business_settings s on s.business_id = c.business_id
  where c.undone_at is null and c.invoice_id is null
    and c.confirmed_at <= clock_timestamp() - interval '2 minutes'
    and o.status in ('confirmed', 'delivered')
    and (s.numbering = 'per_client' or s.next_invoice_number is not null)
    and not exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents is null)
    and exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents > 0)
  order by c.confirmed_at
  limit 50
$$;

-- Gives the invoice, or null when there is nothing to issue (any more): undone, or issued by
-- another run. The order is locked first, as undoing and changing lock it, so only one of them happens.
create function public.issue_invoice(p_confirmation uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  asked public.order_confirmations;
  o public.orders;
  place public.locations;
  customer public.clients;
  settings public.business_settings;
  lang text;
  made uuid;
  given text;
  printer uuid;
begin
  select * into asked from public.order_confirmations c where c.id = p_confirmation;
  if not found then return null; end if;
  select * into o from public.orders x where x.id = asked.order_id for update;
  select * into asked from public.order_confirmations c where c.id = p_confirmation for update;
  if asked.undone_at is not null or asked.invoice_id is not null or o.status not in ('confirmed', 'delivered')
    or clock_timestamp() < asked.confirmed_at + interval '2 minutes'
    or exists (select 1 from public.invoices i where i.order_id = o.id and i.status = 'issued')
    or exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents is null)
    or not exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents > 0)
  then return null; end if;

  select * into place from public.locations l where l.id = o.location_id;
  select * into customer from public.clients c where c.id = o.client_id;
  select * into settings from public.business_settings s where s.business_id = o.business_id;
  select coalesce(customer.document_language, b.default_document_language) into lang from public.businesses b where b.id = o.business_id;
  given := private.next_invoice_number(o.business_id, o.client_id);

  insert into public.invoices (business_id, client_id, location_id, order_id, number, date, ship_date, bill_to, ship_to, language, total_cents, issued_by)
  select o.business_id, o.client_id, o.location_id, o.id, given, o.delivery_date, o.delivery_date,
    case when place.bill_to is null
      then jsonb_build_object('name', customer.name, 'address', to_jsonb(customer.billing_address))
      else jsonb_build_object('name', place.bill_to[1], 'address', to_jsonb(place.bill_to[2:]))
    end,
    jsonb_build_object('name', place.name, 'address', to_jsonb(place.address)),
    lang,
    (select sum((i.unit_price_cents::bigint * i.quantity + 500) / 1000) from public.order_items i where i.order_id = o.id and i.quantity > 0),
    asked.confirmed_by
  returning id into made;

  insert into public.invoice_items (
    business_id, invoice_id, location_id, position, order_item_id, product_id, item_code, description, unit, quantity, unit_price_cents, amount_cents
  )
  select o.business_id, made, o.location_id, (row_number() over (order by i.position, i.id)) - 1, i.id, i.product_id, coalesce(p.item_code, ''),
    case lang when 'es' then i.name_es else i.name_en end, case lang when 'es' then i.unit_es else i.unit_en end,
    i.quantity, i.unit_price_cents, (i.unit_price_cents::bigint * i.quantity + 500) / 1000
  from public.order_items i
  left join public.products p on p.id = i.product_id
  where i.order_id = o.id and i.quantity > 0;

  update public.order_confirmations c set invoice_id = made where c.id = asked.id;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (o.business_id, asked.confirmed_by, 'system', 'issue_invoice', 'invoice', made, jsonb_build_object('number', given, 'reference', o.reference));

  if settings.print_automatically then
    select p.id into printer from public.printers p where p.business_id = o.business_id and p.is_default and p.active;
    if printer is not null then
      insert into public.print_jobs (business_id, invoice_id, printer_id, revision, automatic, submit_key)
      values (o.business_id, made, printer, 1, true, gen_random_uuid());
    end if;
  end if;
  return made;
end;
$$;

-- ---------------------------------------------------------------------------
-- Undoing names the invoicing it takes back
-- ---------------------------------------------------------------------------

-- Pressed on a screen that is behind, it must not take back a later one. Without the time, as before.
drop function public.undo_confirm(uuid, text, uuid, text);
create function public.undo_confirm(p_user uuid, p_via text, p_business uuid, p_reference text, p_confirmed_at timestamptz default null)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.office_member(p_user, p_business);
  seen public.orders;
begin
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if seen.status = 'sent' then return seen.reference; end if;
  if seen.status <> 'confirmed' then raise exception 'closed' using errcode = 'P0001'; end if;
  if p_confirmed_at is not null and p_confirmed_at <> seen.confirmed_at then raise exception 'stale' using errcode = 'P0001'; end if;
  if clock_timestamp() > seen.confirmed_at + interval '2 minutes'
    or exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued')
  then raise exception 'undo_expired' using errcode = 'P0001'; end if;
  update public.orders o set status = 'sent', confirmed_at = null where o.id = seen.id;
  update public.order_confirmations c set undone_at = now()
  where c.order_id = seen.id and c.undone_at is null and c.invoice_id is null;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'undo_confirm', 'order', seen.id, jsonb_build_object('reference', seen.reference));
  return seen.reference;
end;
$$;

-- ---------------------------------------------------------------------------
-- Printing by itself
-- ---------------------------------------------------------------------------

-- Takes the automatic prints to send now, so two runs never send one twice. One that failed is
-- tried three times in all. One cut off while sending may have been sent, so it is not tried
-- again: it is marked failed, and the office is told.
create function public.claim_automatic_prints()
returns table (submit_key uuid, invoice_id uuid, printer_email text)
language plpgsql
set search_path = ''
as $$
begin
  update public.print_jobs j set status = 'failed', attempts = 3, error = 'interrupted'
  where j.automatic and j.status = 'sending' and j.created_at < now() - interval '10 minutes';

  insert into public.office_alerts (business_id, kind, order_id, details)
  select j.business_id, 'print_failed', i.order_id, jsonb_build_object('print_job', j.id, 'number', i.number)
  from public.print_jobs j join public.invoices i on i.id = j.invoice_id
  where j.automatic and j.status = 'failed' and j.attempts >= 3
    and not exists (select 1 from public.office_alerts a where a.kind = 'print_failed' and a.details ->> 'print_job' = j.id::text);

  return query
  with taken as (
    select j.id from public.print_jobs j
    join public.invoices i on i.id = j.invoice_id
    where j.automatic and i.status = 'issued' and i.pdf_path is not null
      and (j.status = 'waiting' or (j.status = 'failed' and j.attempts < 3))
    order by j.created_at
    limit 20
    for update of j skip locked
  )
  update public.print_jobs j set status = 'sending', attempts = j.attempts + 1, error = null
  from taken, public.printers p
  where j.id = taken.id and p.id = j.printer_id
  returning j.submit_key, j.invoice_id, p.email;
end;
$$;

-- ---------------------------------------------------------------------------
-- The clock: wakes the worker every minute
-- ---------------------------------------------------------------------------

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Made here and read only here, so nobody ever sees or types it.
select vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'invoice_worker', 'Proves the clock is calling the invoice worker')
where not exists (select 1 from vault.secrets s where s.name = 'invoice_worker');

create function public.is_invoice_worker(p_secret text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets s where s.name = 'invoice_worker' and s.decrypted_secret = p_secret)
$$;

-- Does nothing until the project's own address is kept in the vault as `project_url`.
create function private.wake_invoice_worker()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  address text;
  secret text;
begin
  select s.decrypted_secret into address from vault.decrypted_secrets s where s.name = 'project_url';
  select s.decrypted_secret into secret from vault.decrypted_secrets s where s.name = 'invoice_worker';
  if address is null or secret is null then return; end if;
  perform net.http_post(
    url := address || '/functions/v1/invoices',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 50000
  );
end;
$$;

select cron.schedule('issue-invoices', '* * * * *', 'select private.wake_invoice_worker()');

-- The clock's own record of runs grows by one a minute: a week is kept.
select cron.schedule('forget-old-runs', '17 8 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);

revoke execute on function
  public.due_confirmations(), public.issue_invoice(uuid), public.claim_automatic_prints(), public.is_invoice_worker(text),
  public.undo_confirm(uuid, text, uuid, text, timestamptz), private.wake_invoice_worker()
from public, anon, authenticated;
grant execute on function
  public.due_confirmations(), public.issue_invoice(uuid), public.claim_automatic_prints(), public.is_invoice_worker(text),
  public.undo_confirm(uuid, text, uuid, text, timestamptz)
to service_role;
