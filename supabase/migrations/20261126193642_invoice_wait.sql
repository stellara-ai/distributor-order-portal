-- How long the office may take back Invoice before the invoice gets its number: a business
-- setting of 0 to 5 minutes, 2 by default. At 0 the invoice is issued during the press, and
-- the clock is woken at once to keep its PDF and print it.
--
-- Each invoiced order keeps its own end of the wait (`orders.undo_until`), set when Invoice is
-- pressed, so changing the setting never moves an order already waiting. The screens read it
-- from the order, and every rule below compares with it.

alter table public.business_settings
  add column invoice_wait_minutes smallint not null default 2 check (invoice_wait_minutes between 0 and 5);

alter table public.orders add column undo_until timestamptz;
update public.orders o set undo_until = o.confirmed_at + interval '2 minutes' where o.confirmed_at is not null;

-- ---------------------------------------------------------------------------
-- Invoicing an order: the wait starts, or at 0 the invoice is issued now
-- ---------------------------------------------------------------------------

create or replace function public.confirm_order(p_user uuid, p_via text, p_business uuid, p_reference text, p_seen_revision int)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.office_member(p_user, p_business);
  seen public.orders;
  wait smallint;
  asked uuid;
begin
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if seen.status = 'confirmed' then return seen.reference; end if;
  if seen.status <> 'sent' then raise exception 'closed' using errcode = 'P0001'; end if;
  if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
  if seen.cancel_request is not null and seen.cancel_request ->> 'keptAt' is null then
    raise exception 'not_invoiceable' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.order_items i where i.order_id = seen.id and i.quantity > 0 and i.unit_price_cents > 0) then
    raise exception 'not_invoiceable' using errcode = 'P0001';
  end if;
  select s.invoice_wait_minutes into wait from public.business_settings s where s.business_id = p_business;
  update public.orders o set status = 'confirmed', confirmed_at = now(), undo_until = now() + make_interval(mins => coalesce(wait, 2))
  where o.id = seen.id;
  insert into public.order_confirmations (business_id, order_id, confirmed_by) values (p_business, seen.id, who)
  returning id into asked;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'confirm_order', 'order', seen.id, jsonb_build_object('reference', seen.reference));

  -- No wait: the number now, when every line has a price; the PDF and the print follow within seconds.
  -- A line without a price, or numbering not yet set, leaves it to the clock, as with a wait.
  if wait = 0 then
    begin
      if public.issue_invoice(asked) is not null then perform private.wake_invoice_worker(); end if;
    exception when sqlstate 'P0001' then
      if sqlerrm <> 'numbering_not_set' then raise; end if;
    end;
  end if;
  return seen.reference;
end;
$$;

-- ---------------------------------------------------------------------------
-- The wait each order kept, wherever the two minutes were
-- ---------------------------------------------------------------------------

create or replace function public.due_confirmations()
returns table (confirmation_id uuid)
language sql stable
set search_path = ''
as $$
  select c.id
  from public.order_confirmations c
  join public.orders o on o.id = c.order_id
  join public.business_settings s on s.business_id = c.business_id
  where c.undone_at is null and c.invoice_id is null
    and coalesce(o.undo_until, c.confirmed_at + interval '2 minutes') <= clock_timestamp()
    and o.status in ('confirmed', 'delivered')
    and (s.numbering = 'per_client' or s.next_invoice_number is not null)
    and not exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents is null)
    and exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents > 0)
  order by c.confirmed_at
  limit 50
$$;

-- Only the wait's test changes: `o.undo_until` in place of two minutes after the confirmation
-- (still two minutes for an order without one).
create or replace function public.issue_invoice(p_confirmation uuid)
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
    or clock_timestamp() < coalesce(o.undo_until, asked.confirmed_at + interval '2 minutes')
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

create or replace function public.undo_confirm(p_user uuid, p_via text, p_business uuid, p_reference text, p_confirmed_at timestamptz default null)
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
  if clock_timestamp() > seen.undo_until
    or exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued')
  then raise exception 'undo_expired' using errcode = 'P0001'; end if;
  update public.orders o set status = 'sent', confirmed_at = null, undo_until = null where o.id = seen.id;
  update public.order_confirmations c set undone_at = now()
  where c.order_id = seen.id and c.undone_at is null and c.invoice_id is null;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'undo_confirm', 'order', seen.id, jsonb_build_object('reference', seen.reference));
  return seen.reference;
end;
$$;

-- Invoice at 0 wakes the clock from the press.
grant execute on function private.wake_invoice_worker() to service_role;

