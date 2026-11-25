-- The office changes an order's lines, moves its day, answers a cancel request, invoices it
-- and takes that back. As with the chef's orders, everything is saved, or nothing.
--
-- Only the server calls these, for the person it has signed in; the rules are applied before,
-- by the use cases. Kept here is what must hold at the moment of saving: the person is in the
-- office, the order is the version they saw, and no invoice of it has been issued.

-- The membership of someone in the business's office. Held until the end, so access taken
-- away meanwhile waits or is seen.
create function private.office_member(p_user uuid, p_business uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  found_id uuid;
begin
  select m.id into found_id from public.memberships m
  where m.user_id = p_user and m.business_id = p_business and m.role = 'admin' and m.removed_at is null
  for share;
  if found_id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  return found_id;
end;
$$;

-- `p_order` is the order as it should be, with its `items` in order and `seen_status`, its
-- status when it was read. A line names the one it is sent instead of by that line's product,
-- or by its id when it is not in the catalog. `p_price` is a price to keep as the client's for
-- later orders: only where they have none, so it never changes a price.
create function public.save_office_order(
  p_user uuid, p_via text, p_action text, p_business uuid, p_reference text, p_seen_revision int, p_order jsonb, p_price jsonb
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.office_member(p_user, p_business);
  seen public.orders;
  price_list uuid;
begin
  if p_action not in ('edit_line', 'add_line', 'cancel_order', 'keep_order', 'move_delivery') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if seen.revision is distinct from p_seen_revision or seen.status is distinct from p_order ->> 'seen_status' then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued') then
    raise exception 'invoiced' using errcode = 'P0001';
  end if;
  if seen.status = 'canceled' or (p_action in ('cancel_order', 'keep_order', 'move_delivery') and seen.status <> 'sent') then
    raise exception 'closed' using errcode = 'P0001';
  end if;

  update public.orders o set
    status = case when p_action = 'cancel_order' then 'canceled' else seen.status end,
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
    values (price_list, (p_price ->> 'product_id')::uuid, p_business, (p_price ->> 'price_cents')::int)
    on conflict (price_list_id, product_id) do nothing;
    if found then
      insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
      values (p_business, who, p_via, 'save_price', 'price_list', price_list, p_price);
    end if;
  end if;

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, p_action, 'order', seen.id, jsonb_build_object('reference', seen.reference, 'before', to_jsonb(seen)));
  return seen.reference;
end;
$$;

-- Invoicing an order on screen: it starts the time to undo. Its number comes when that ends.
-- Doing it again, or twice at once, changes nothing more.
create function public.confirm_order(p_user uuid, p_via text, p_business uuid, p_reference text, p_seen_revision int)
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
  if seen.status = 'confirmed' then return seen.reference; end if;
  if seen.status <> 'sent' then raise exception 'closed' using errcode = 'P0001'; end if;
  if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
  if seen.cancel_request is not null and seen.cancel_request ->> 'keptAt' is null then
    raise exception 'not_invoiceable' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.order_items i where i.order_id = seen.id and i.quantity > 0 and i.unit_price_cents > 0) then
    raise exception 'not_invoiceable' using errcode = 'P0001';
  end if;
  update public.orders o set status = 'confirmed', confirmed_at = now() where o.id = seen.id;
  insert into public.order_confirmations (business_id, order_id, confirmed_by) values (p_business, seen.id, who);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'confirm_order', 'order', seen.id, jsonb_build_object('reference', seen.reference));
  return seen.reference;
end;
$$;

-- For two minutes by the database's clock (`UNDO_MS` in `core/orderStatus.ts`), and never once its invoice is issued.
create function public.undo_confirm(p_user uuid, p_via text, p_business uuid, p_reference text)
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

create function public.save_delivery_times(p_user uuid, p_via text, p_business uuid, p_setting jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.office_member(p_user, p_business);
  before jsonb;
begin
  select b.delivery_times into before from public.businesses b where b.id = p_business for update;
  update public.businesses b set delivery_times = p_setting where b.id = p_business;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_delivery_times', 'business', p_business, jsonb_build_object('before', before));
end;
$$;

revoke execute on function
  private.office_member(uuid, uuid),
  public.save_office_order(uuid, text, text, uuid, text, int, jsonb, jsonb),
  public.confirm_order(uuid, text, uuid, text, int),
  public.undo_confirm(uuid, text, uuid, text),
  public.save_delivery_times(uuid, text, uuid, jsonb)
from public, anon, authenticated;
grant execute on function
  private.office_member(uuid, uuid),
  public.save_office_order(uuid, text, text, uuid, text, int, jsonb, jsonb),
  public.confirm_order(uuid, text, uuid, text, int),
  public.undo_confirm(uuid, text, uuid, text),
  public.save_delivery_times(uuid, text, uuid, jsonb)
to service_role;
