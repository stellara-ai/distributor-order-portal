-- Signing (owner, 2026-12-04). Delivered is said, never assumed from a signature:
--   - Whoever signs, on any day and on any device, says whether it was delivered: everything arrived,
--     checked, not checked, or not delivered yet (`signed_early`). The office's and the driver's device
--     may now take a signature before delivery too, so it is no longer the client's alone.
--   - A signature before delivery counts for the invoice issued now: one given before the order was last
--     confirmed went with an invoice voided or revised since. So more than one may be kept per order.
--   - Someone signing in another's name (a person chosen from the location's signers, on another's
--     device or by another's hand) is told: `signed_for_you`, to that person only.
--   - A signature before delivery no longer tells the customer their order was delivered.
-- Each function is changed from its live definition.

alter table public.deliveries drop constraint deliveries_early_is_the_clients;
drop index public.deliveries_one_early;

create or replace function private.notification_event_ok(event text)
 returns boolean
 language sql
 immutable
 set search_path to ''
as $function$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'order_canceled_by_office',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed', 'invoice_issued', 'invoice_corrected',
    'driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved',
    'photo_ready', 'photo_failed',
    'order_reminder', 'favorite_ready',
    'signed_for_you'
  )
$function$;

create or replace function private.queue_notification_events()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  the_order uuid := case when new.entity = 'order' then new.entity_id end;
  events text[];
begin
  if new.entity = 'invoice' then
    select i.order_id into the_order from public.invoices i where i.id = new.entity_id;
  end if;
  if the_order is null then return new; end if;

  events := case new.action
    when 'submit_order' then array['order_new', 'driver_order_new']
    when 'change_order' then array['order_changed_by_chef', 'driver_order_changed']
    when 'ask_to_cancel' then array['cancel_requested']
    when 'issue_invoice' then array['order_confirmed', 'invoice_issued']
    when 'reissue_invoice' then array['invoice_corrected', 'invoice_issued']
    when 'revise_invoice' then array['invoice_corrected', 'invoice_issued']
    when 'edit_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'add_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'move_delivery' then array['delivery_moved', 'driver_delivery_moved']
    when 'cancel_order' then array['cancel_answered', 'driver_order_canceled']
    when 'office_cancel' then array['order_canceled_by_office', 'driver_order_canceled']
    when 'keep_order' then array['cancel_answered']
    -- Signed before delivery: nothing was delivered yet.
    when 'record_delivery' then
      case when new.details ->> 'outcome' = 'signed_early' then array['delivery_signed'] else array['order_delivered', 'delivery_signed'] end
      || case when new.details ? 'signed_for' then array['signed_for_you'] else array[]::text[] end
    else array[]::text[]
  end;

  insert into public.notification_events (business_id, audit_id, event, order_id, actor_membership_id, details)
  select new.business_id, new.id, e, the_order, new.membership_id,
    jsonb_build_object('action', new.action)
      || (new.details - 'after' - 'before')
      || jsonb_strip_nulls(jsonb_build_object('was_delivery_date', new.details -> 'before' ->> 'delivery_date'))
  from unnest(events) as e
  on conflict (audit_id, event) do nothing;
  return new;
end;
$function$;

create or replace function public.record_delivery(p_user uuid, p_via text, p_reference text, p_location uuid, p_submit_key uuid, p_delivery jsonb)
 returns uuid
 language plpgsql
 set search_path to ''
as $function$
declare
  place public.locations;
  who public.memberships;
  o public.orders;
  invoice public.invoices;
  early public.deliveries;
  outcome text := p_delivery ->> 'outcome';
  under_early boolean := coalesce((p_delivery ->> 'use_early')::boolean, false);
  signer uuid;
  signer_user uuid;
  signer_name text := nullif(trim(p_delivery ->> 'signer_name'), '');
  signature text := p_delivery ->> 'signature_path';
  photo text := p_delivery ->> 'photo_path';
  folder text;
  may boolean;
  new_signer boolean := false;
  signed_for jsonb;
  made uuid;
begin
  select * into place from public.locations l where l.id = p_location;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select coalesce(c.client_signing, b.client_signing) into may
  from public.clients c join public.businesses b on b.id = c.business_id where c.id = place.client_id;

  -- The office and drivers; a client's user of this location where clients sign.
  select m.* into who from public.memberships m
  where m.user_id = p_user and m.business_id = place.business_id and m.removed_at is null
    and (
      (m.client_id is null and private.can(p_user, place.business_id, 'deliveries.record'))
      or (m.client_id = place.client_id and may and private.can_at(p_user, place.business_id, place.id, 'deliveries.sign'))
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

  -- Whoever signs says whether it was delivered, any day; only the business marks it signed on paper.
  if who.client_id is not null and outcome = 'signed_on_paper' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- The signature given before delivery on the invoice issued now: one given before the order was
  -- last confirmed went with an invoice voided or revised since.
  select * into early from public.deliveries d
  where d.invoice_id = invoice.id and d.outcome = 'signed_early' and d.recorded_at >= o.confirmed_at
  order by d.recorded_at desc limit 1;
  if outcome = 'signed_early' and early.id is not null then raise exception 'closed' using errcode = 'P0001'; end if;
  if outcome = 'signed_early' and under_early then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  if outcome = 'signed_on_paper' then
    signature := null;
    signer_name := null;
  elsif under_early then
    if early.id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    signature := early.signature_path;
    signer := early.signer_contact_id;
    signer_user := early.signer_membership_id;
    signer_name := early.signer_name;
  else
    if p_delivery ->> 'signer_contact_id' is not null then
      select c.id, c.name into signer, signer_name from public.location_contacts c
      where c.id = (p_delivery ->> 'signer_contact_id')::uuid and c.location_id = place.id and c.active and c.approved_signer;
      if not found then
        select m.id, m.name into signer_user, signer_name from public.memberships m
        where m.id = (p_delivery ->> 'signer_contact_id')::uuid and m.client_id = place.client_id and m.removed_at is null
          and (m.all_locations or exists (select 1 from public.membership_locations ml where ml.membership_id = m.id and ml.location_id = place.id));
        if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
      end if;
    elsif who.client_id is not null then
      signer_user := who.id;
      signer_name := who.name;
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

    -- Signed in someone else's name, by another's hand or on another's device: that person is told.
    if signer_user is not null and signer_user <> who.id then
      signed_for := jsonb_build_object('membership', signer_user);
    elsif signer is not null and not new_signer then
      signed_for := jsonb_build_object('contact', signer);
    end if;
  end if;
  folder := place.business_id || '/' || place.id || '/' || o.id || '/';
  if photo is not null and left(photo, length(folder)) <> folder then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  insert into public.deliveries (
    business_id, location_id, order_id, invoice_id, outcome, check_mode, signer_contact_id, signer_membership_id, signer_name, signature_path, photo_path,
    recorded_by, signed_at, submit_key, by_client
  ) values (
    place.business_id, place.id, o.id, invoice.id, outcome, p_delivery ->> 'check_mode', signer, signer_user, signer_name, signature, photo,
    -- A device's clock may be ahead.
    who.id, least((p_delivery ->> 'signed_at')::timestamptz, now()), p_submit_key, who.client_id is not null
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
  values (place.business_id, who.id, p_via, 'record_delivery', 'order', o.id,
    jsonb_build_object('reference', o.reference, 'outcome', outcome, 'delivery', made)
      || case when signed_for is null then '{}'::jsonb else jsonb_build_object('signed_for', signed_for) end);
  return made;
end;
$function$;
