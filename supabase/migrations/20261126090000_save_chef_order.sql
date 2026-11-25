-- A chef sends an order, changes it, or asks to cancel it: everything is saved, or nothing.
--
-- Only the server calls this, for the person it has signed in. The rules (days, times, prices,
-- what a change may touch) are applied before, by the use cases in `_shared/use-cases`. Kept
-- here is what must hold at the moment of saving: the person may still order for the location,
-- the order is the version they saw and the office has not taken it, and one send saves once.
--
-- `p_order` is the order as it should be, with its `items` in order. A line already on it keeps
-- what the office did to it: only its place, quantity and price are written again.
create function public.save_chef_order(
  p_user uuid, p_via text, p_action text, p_submit_key uuid, p_seen_revision int, p_order jsonb
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  place public.locations;
  who public.memberships;
  seen public.orders;
  saved_id uuid;
  saved_reference text;
  changed boolean := true;
begin
  if p_action not in ('submit_order', 'change_order', 'ask_to_cancel', 'withdraw_cancel') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select * into place from public.locations l where l.id = (p_order ->> 'location_id')::uuid and l.active;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Held until the end, so access taken away meanwhile waits or is seen.
  select m.* into who from public.memberships m
  where m.user_id = p_user and m.business_id = place.business_id and m.client_id = place.client_id
    and m.role = 'client' and m.removed_at is null
    and (m.all_locations or exists (
      select 1 from public.membership_locations ml where ml.membership_id = m.id and ml.location_id = place.id
    ))
  for share of m;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  -- The same send, again or at the same time, returns what it first saved.
  if p_submit_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_submit_key::text, 0));
    select o.reference into saved_reference
    from public.order_submissions s join public.orders o on o.id = s.order_id
    where s.submit_key = p_submit_key and o.location_id = place.id;
    if found then return saved_reference; end if;
  end if;

  if p_action = 'submit_order' then
    if p_submit_key is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    update public.business_settings s set next_order_number = s.next_order_number + 1
    where s.business_id = place.business_id
    returning (s.next_order_number - 1)::text into saved_reference;
    if saved_reference is null then raise exception 'numbering_not_set' using errcode = 'P0001'; end if;
    insert into public.orders (
      business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, placed_by_phone,
      delivery_date, delivery_time, note
    ) values (
      place.business_id, place.client_id, place.id, saved_reference, who.id, who.name, who.email, who.phone,
      (p_order ->> 'delivery_date')::date, nullif(p_order -> 'delivery_time', 'null'), p_order ->> 'note'
    ) returning id into saved_id;
  else
    select * into seen from public.orders o
    where o.business_id = place.business_id and o.location_id = place.id and o.reference = p_order ->> 'reference'
    for update;
    if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if seen.status <> 'sent' then raise exception 'closed' using errcode = 'P0001'; end if;
    if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
    saved_id := seen.id;
    saved_reference := seen.reference;
    changed := (p_order ->> 'revision')::int <> seen.revision;
    if changed then
      update public.orders o set
        delivery_date = (p_order ->> 'delivery_date')::date,
        moved_from = (p_order ->> 'moved_from')::date,
        moved_at = (p_order ->> 'moved_at')::timestamptz,
        delivery_time = nullif(p_order -> 'delivery_time', 'null'),
        note = p_order ->> 'note',
        chef_change = nullif(p_order -> 'chef_change', 'null'),
        cancel_request = nullif(p_order -> 'cancel_request', 'null'),
        revision = seen.revision + 1
      where o.id = saved_id;
    end if;
  end if;

  if changed and p_action in ('submit_order', 'change_order') then
    delete from public.order_items oi
    where oi.order_id = saved_id and not exists (
      select 1 from jsonb_array_elements(p_order -> 'items') i
      where (i ->> 'product_id')::uuid = oi.product_id
        or (i ->> 'product_id' is null and oi.product_id is null and (i ->> 'id')::uuid = oi.id)
    );
    insert into public.order_items (
      id, business_id, order_id, location_id, position, product_id, name_en, name_es, unit_en, unit_es, quantity,
      unit_price_cents, original_quantity, removal_reason, changed_at, added_at
    )
    select coalesce(kept.id, (i.line ->> 'id')::uuid, gen_random_uuid()), place.business_id, saved_id, place.id, i.n - 1,
      (i.line ->> 'product_id')::uuid, i.line ->> 'name_en', i.line ->> 'name_es', i.line ->> 'unit_en', i.line ->> 'unit_es',
      (i.line ->> 'quantity')::int, (i.line ->> 'unit_price_cents')::int, (i.line ->> 'original_quantity')::int,
      i.line ->> 'removal_reason', (i.line ->> 'changed_at')::timestamptz, (i.line ->> 'added_at')::timestamptz
    from jsonb_array_elements(p_order -> 'items') with ordinality as i(line, n)
    left join public.order_items kept on kept.order_id = saved_id and kept.product_id = (i.line ->> 'product_id')::uuid
    on conflict (id) do update set
      position = excluded.position, quantity = excluded.quantity, unit_price_cents = excluded.unit_price_cents
    where public.order_items.order_id = excluded.order_id
      and public.order_items.product_id is not distinct from excluded.product_id;
    -- An id that belongs to another order's line changes nothing there, and fails here.
    if (select count(*) from public.order_items oi where oi.order_id = saved_id) <> jsonb_array_length(p_order -> 'items') then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
  end if;

  if p_submit_key is not null then
    insert into public.order_submissions (submit_key, business_id, order_id) values (p_submit_key, place.business_id, saved_id);
  end if;
  if changed then
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (place.business_id, who.id, p_via, p_action, 'order', saved_id, jsonb_build_object('reference', saved_reference)
      || case when p_action = 'submit_order' then '{}' else jsonb_build_object('before', to_jsonb(seen)) end);
  end if;
  return saved_reference;
end;
$$;

revoke execute on function public.save_chef_order(uuid, text, text, uuid, int, jsonb) from public, anon, authenticated;
grant execute on function public.save_chef_order(uuid, text, text, uuid, int, jsonb) to service_role;
