-- Signing an invoice: at the door on the office's or the driver's device, or by the client on
-- their own where the business allows it, even before the delivery. The invoice never changes
-- and no credit is issued. Saved by the server for the person it has signed in, whole or not at all.

-- ---------------------------------------------------------------------------
-- Whether clients sign on their own devices
-- ---------------------------------------------------------------------------

alter table public.businesses add column client_signing boolean not null default false;
-- Null takes the business's.
alter table public.clients add column client_signing boolean;

-- ---------------------------------------------------------------------------
-- Signed before the delivery, then what arrived
-- ---------------------------------------------------------------------------

-- A client may sign before anything arrives. That says the invoice was seen and signed, and
-- nothing of what arrived: the order is not delivered by it, and what arrived is still recorded
-- once, at the door, under that signature or a new one.
alter table public.deliveries drop constraint deliveries_outcome_check;
alter table public.deliveries add constraint deliveries_outcome_check
  check (outcome in ('all_received', 'exceptions', 'not_checked', 'signed_on_paper', 'signed_early'));
alter table public.deliveries add column by_client boolean not null default false;
-- The invoice with its signature, beside the one issued, which is never replaced. In the invoices bucket.
alter table public.deliveries add column signed_pdf_path text;
alter table public.deliveries add constraint deliveries_early_is_the_clients check (outcome <> 'signed_early' or by_client);

drop index public.deliveries_order_id_idx;
create unique index deliveries_one_arrival on public.deliveries (order_id) where outcome <> 'signed_early';
create unique index deliveries_one_early on public.deliveries (order_id) where outcome = 'signed_early';

-- ---------------------------------------------------------------------------
-- Recording it
-- ---------------------------------------------------------------------------

-- `p_delivery`: outcome, check_mode, signer_contact_id or signer_name, signature_path, photo_path,
-- signed_at, use_early (sign under the signature already there), and `items`, only the lines
-- that did not arrive whole. The files are already in the private bucket, put there by the server.
create function public.record_delivery(p_user uuid, p_via text, p_reference text, p_location uuid, p_submit_key uuid, p_delivery jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  place public.locations;
  who public.memberships;
  o public.orders;
  invoice public.invoices;
  early public.deliveries;
  outcome text := p_delivery ->> 'outcome';
  signer uuid;
  signer_name text := nullif(trim(p_delivery ->> 'signer_name'), '');
  signature text := p_delivery ->> 'signature_path';
  photo text := p_delivery ->> 'photo_path';
  folder text;
  may boolean;
  today date;
  new_signer boolean := false;
  made uuid;
begin
  select * into place from public.locations l where l.id = p_location;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select coalesce(c.client_signing, b.client_signing), (now() at time zone b.time_zone)::date into may, today
  from public.clients c join public.businesses b on b.id = c.business_id where c.id = place.client_id;

  -- The office and drivers; a client's user of this location where clients sign.
  select m.* into who from public.memberships m
  where m.user_id = p_user and m.business_id = place.business_id and m.removed_at is null
    and (
      m.role in ('admin', 'driver')
      or (m.role = 'client' and may and m.client_id = place.client_id and (m.all_locations or exists (
        select 1 from public.membership_locations ml where ml.membership_id = m.id and ml.location_id = place.id
      )))
    )
  for share of m;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  -- The same save, again or at the same time, gives what it first recorded.
  perform pg_advisory_xact_lock(hashtextextended(p_submit_key::text, 0));
  select d.id into made from public.deliveries d where d.submit_key = p_submit_key and d.location_id = place.id;
  if found then return made; end if;

  select * into o from public.orders x where x.business_id = place.business_id and x.location_id = place.id and x.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into invoice from public.invoices i where i.order_id = o.id and i.status = 'issued' and not i.imported;
  if not found then raise exception 'not_issued' using errcode = 'P0001'; end if;
  if o.status <> 'confirmed' then raise exception 'closed' using errcode = 'P0001'; end if;

  -- Before its day a client can only say they signed, not that anything arrived; after, only what arrived.
  if who.role = 'client' and (outcome = 'signed_on_paper' or (outcome = 'signed_early') <> (today < o.delivery_date)) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if who.role <> 'client' and outcome = 'signed_early' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into early from public.deliveries d where d.order_id = o.id and d.outcome = 'signed_early';
  if outcome = 'signed_early' and early.id is not null then raise exception 'closed' using errcode = 'P0001'; end if;

  if outcome = 'signed_on_paper' then
    signature := null;
    signer_name := null;
  elsif coalesce((p_delivery ->> 'use_early')::boolean, false) then
    if early.id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    signature := early.signature_path;
    signer := early.signer_contact_id;
    signer_name := early.signer_name;
  else
    if p_delivery ->> 'signer_contact_id' is not null then
      select c.id, c.name into signer, signer_name from public.location_contacts c
      where c.id = (p_delivery ->> 'signer_contact_id')::uuid and c.location_id = place.id and c.active and c.approved_signer;
      if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    elsif signer_name is not null then
      select c.id into signer from public.location_contacts c
      where c.location_id = place.id and c.active and lower(trim(c.name)) = lower(signer_name) limit 1;
      if signer is null then
        insert into public.location_contacts (business_id, location_id, name, role, approved_signer, added_at_delivery)
        values (place.business_id, place.id, signer_name, 'receives', true, true) returning id into signer;
        new_signer := true;
      end if;
    end if;
    -- Only a file the server put in this order's own folder.
    folder := place.business_id || '/' || place.id || '/' || o.id || '/';
    if signature is null or left(signature, length(folder)) <> folder then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  folder := place.business_id || '/' || place.id || '/' || o.id || '/';
  if photo is not null and left(photo, length(folder)) <> folder then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  insert into public.deliveries (
    business_id, location_id, order_id, invoice_id, outcome, check_mode, signer_contact_id, signer_name, signature_path, photo_path,
    recorded_by, signed_at, submit_key, by_client
  ) values (
    place.business_id, place.id, o.id, invoice.id, outcome, p_delivery ->> 'check_mode', signer, signer_name, signature, photo,
    -- A device's clock may be ahead.
    who.id, least((p_delivery ->> 'signed_at')::timestamptz, now()), p_submit_key, who.role = 'client'
  ) returning id into made;

  if outcome = 'exceptions' then
    insert into public.delivery_items (delivery_id, invoice_item_id, invoice_id, business_id, location_id, problem, delivered_quantity, reason)
    select made, t.id, invoice.id, place.business_id, place.id, i ->> 'problem', (i ->> 'delivered_quantity')::int, coalesce(i ->> 'reason', '')
    from jsonb_array_elements(p_delivery -> 'items') i
    join public.invoice_items t on t.id = (i ->> 'invoice_item_id')::uuid and t.invoice_id = invoice.id;
    -- Every line named is the invoice's, and what arrived short is less than what was invoiced.
    if jsonb_array_length(p_delivery -> 'items') = 0
      or (select count(*) from public.delivery_items x where x.delivery_id = made) <> jsonb_array_length(p_delivery -> 'items')
      or exists (
        select 1 from public.delivery_items x join public.invoice_items t on t.id = x.invoice_item_id
        where x.delivery_id = made and x.delivered_quantity >= t.quantity
      )
    then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;

  if outcome <> 'signed_early' then
    update public.orders x set status = 'delivered', delivered_at = now() where x.id = o.id;
  end if;

  insert into public.office_alerts (business_id, kind, order_id, details)
  select place.business_id, k.kind, o.id, jsonb_build_object('delivery', made)
  from (values ('new_signer', new_signer), ('not_checked', outcome = 'not_checked'), ('delivery_problems', outcome = 'exceptions')) as k(kind, applies)
  where k.applies;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (place.business_id, who.id, p_via, 'record_delivery', 'order', o.id, jsonb_build_object('reference', o.reference, 'outcome', outcome, 'delivery', made));
  return made;
end;
$$;

revoke execute on function public.record_delivery(uuid, text, text, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_delivery(uuid, text, text, uuid, uuid, jsonb) to service_role;
