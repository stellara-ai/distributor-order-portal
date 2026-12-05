-- The business may cancel an order without saying why (owner, 2026-12-04): save_office_order no
-- longer refuses an office cancel with no reason; one given is still at most 200 characters, and
-- the customer's notice says it only when there is one. Rewritten from the live definition, only
-- that check changed.

CREATE OR REPLACE FUNCTION public.save_office_order(p_user uuid, p_via text, p_action text, p_business uuid, p_reference text, p_seen_revision integer, p_order jsonb, p_price jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  who uuid := private.require(p_user, p_business, 'orders.edit');
  seen public.orders;
  price_list uuid;
  voided public.invoices;
begin
  if p_action not in ('edit_line', 'add_line', 'cancel_order', 'keep_order', 'move_delivery', 'office_cancel') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if seen.revision is distinct from p_seen_revision or seen.status is distinct from p_order ->> 'seen_status' then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  -- Delivered, it is final: not canceled, nothing added (a missing price is given through edit_line, as the use case allows).
  if seen.status = 'delivered' and p_action in ('office_cancel', 'add_line', 'cancel_order', 'keep_order', 'move_delivery') then
    raise exception 'closed' using errcode = 'P0001';
  end if;
  if p_action <> 'office_cancel' and seen.correcting is null
    and exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued') then
    raise exception 'invoiced' using errcode = 'P0001';
  end if;
  -- Canceling: never with an invoice in force (void it first), nor while one waits out its time to undo.
  if p_action = 'office_cancel' and (
    exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued')
    or exists (select 1 from public.order_confirmations c where c.order_id = seen.id and c.undone_at is null and c.invoice_id is null)
  ) then
    raise exception 'invoiced' using errcode = 'P0001';
  end if;
  if seen.status = 'canceled'
    or (p_action in ('cancel_order', 'keep_order', 'move_delivery') and seen.status <> 'sent')
    or (p_action = 'office_cancel' and coalesce(char_length(p_order ->> 'cancel_reason'), 0) > 200) then
    raise exception 'closed' using errcode = 'P0001';
  end if;

  if p_action = 'office_cancel' then
    -- Nothing to void: an invoiced order is refused above.
    null;
  end if;

  update public.orders o set
    status = case when p_action in ('cancel_order', 'office_cancel') then 'canceled' else seen.status end,
    cancel_reason = case when p_action = 'office_cancel' then p_order ->> 'cancel_reason' else o.cancel_reason end,
    correcting = case when p_action = 'office_cancel' then null else o.correcting end,
    delivery_date = (p_order ->> 'delivery_date')::date,
    moved_from = (p_order ->> 'moved_from')::date,
    moved_at = (p_order ->> 'moved_at')::timestamptz,
    cancel_request = nullif(p_order -> 'cancel_request', 'null'),
    revision = seen.revision + 1
  where o.id = seen.id;

  if p_action in ('edit_line', 'add_line') then
    delete from public.order_items oi
    where oi.order_id = seen.id and not exists (
      select 1 from jsonb_array_elements(p_order -> 'items') i
      where (i ->> 'product_id')::uuid = oi.product_id
        or (i ->> 'product_id' is null and oi.product_id is null and (i ->> 'id')::uuid = oi.id)
    );
    insert into public.order_items (
      id, business_id, order_id, location_id, position, product_id, name_en, name_es, unit_en, unit_es, quantity,
      unit_price_cents, original_quantity, removal_reason, changed_at, added_at, match_source
    )
    select coalesce(kept.id, (i.line ->> 'id')::uuid, gen_random_uuid()), p_business, seen.id, seen.location_id, i.n - 1,
      (i.line ->> 'product_id')::uuid, i.line ->> 'name_en', i.line ->> 'name_es', i.line ->> 'unit_en', i.line ->> 'unit_es',
      (i.line ->> 'quantity')::int, (i.line ->> 'unit_price_cents')::int, (i.line ->> 'original_quantity')::int,
      i.line ->> 'removal_reason', (i.line ->> 'changed_at')::timestamptz, (i.line ->> 'added_at')::timestamptz,
      case when i.line ->> 'added_at' is null then 'tap' else 'office' end
    from jsonb_array_elements(p_order -> 'items') with ordinality as i(line, n)
    left join public.order_items kept on kept.order_id = seen.id and kept.product_id = (i.line ->> 'product_id')::uuid
    on conflict (id) do update set
      position = excluded.position, quantity = excluded.quantity, unit_price_cents = excluded.unit_price_cents,
      original_quantity = excluded.original_quantity, removal_reason = excluded.removal_reason, changed_at = excluded.changed_at
    where public.order_items.order_id = excluded.order_id
      and public.order_items.product_id is not distinct from excluded.product_id;
    -- An id that belongs to another order's line changes nothing there, and fails here.
    if (select count(*) from public.order_items oi where oi.order_id = seen.id) <> jsonb_array_length(p_order -> 'items') then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
    update public.order_items oi set substitutes = replaced.id
    from jsonb_array_elements(p_order -> 'items') i
    join public.order_items replaced on replaced.order_id = seen.id
      and coalesce(replaced.product_id, replaced.id) = (i ->> 'substitutes')::uuid
    where oi.order_id = seen.id and oi.added_at is not null
      and coalesce(oi.product_id, oi.id) = coalesce((i ->> 'product_id')::uuid, (i ->> 'id')::uuid);
  end if;

  if p_price is not null then
    select coalesce(l.price_list_id, c.price_list_id) into price_list
    from public.locations l join public.clients c on c.id = l.client_id where l.id = seen.location_id;
    insert into public.price_list_items (price_list_id, product_id, business_id, price_cents)
    select price_list, (p_price ->> 'product_id')::uuid, p_business, (p_price ->> 'price_cents')::int where price_list is not null
    on conflict (price_list_id, product_id) do nothing;
    if found then
      insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
      values (p_business, who, p_via, 'save_price', 'price_list', price_list, p_price);
    end if;
  end if;

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, p_action, 'order', seen.id, jsonb_build_object('reference', seen.reference, 'before', to_jsonb(seen))
      || case when p_action = 'office_cancel' then jsonb_build_object('reason', p_order ->> 'cancel_reason') else '{}'::jsonb end);
  return seen.reference;
end;
$function$;
