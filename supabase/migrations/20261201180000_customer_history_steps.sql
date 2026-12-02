-- Which steps of an order's history its customers see (decided 2026-12-01). The office sees every
-- step, as before. A customer of the location always sees their own steps and the outcomes:
-- sent, changed, cancel asked or withdrawn, kept or canceled, confirmed, the day moved, delivered.
-- The office's line changes (a product added, a quantity changed, a product swapped) only where the
-- location shows its customers the office's changes ("Customers see the office's changes"). Never
-- an undone confirmation, nor an edit that changed only prices: the office correcting itself before
-- the invoice, which shows the final prices. Until now that switch showed all or nothing.
--
-- Each step now also carries the order as it was just before it (`before`), so what a step changed
-- is told against the step before it even where that one is not shown: a hidden change never shows
-- up as part of the next step.

-- An edit that left everything but prices as it was.
create function private.only_prices_changed(p_before jsonb, p_after jsonb)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_before is not null and p_after is not null
    and (select coalesce(jsonb_agg(i - 'unit_price_cents' order by i ->> 'id'), '[]'::jsonb) from jsonb_array_elements(coalesce(p_before -> 'items', '[]'::jsonb)) i)
      = (select coalesce(jsonb_agg(i - 'unit_price_cents' order by i ->> 'id'), '[]'::jsonb) from jsonb_array_elements(coalesce(p_after -> 'items', '[]'::jsonb)) i)
    and p_before -> 'delivery_date' is not distinct from p_after -> 'delivery_date'
    and p_before -> 'delivery_time' is not distinct from p_after -> 'delivery_time'
    and p_before -> 'note' is not distinct from p_after -> 'note'
$$;

-- Whether a customer sees a step. A step not named here (a new kind of step) is not shown until it is.
create function private.customer_sees_step(p_action text, p_before jsonb, p_after jsonb, p_changes_shown boolean)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_action in ('submit_order', 'change_order', 'ask_to_cancel', 'withdraw_cancel', 'keep_order', 'cancel_order', 'confirm_order', 'move_delivery', 'record_delivery')
    or (p_action in ('add_line', 'edit_line') and p_changes_shown and not private.only_prices_changed(p_before, p_after))
$$;

drop function public.order_history(uuid, text);
create function public.order_history(p_location uuid, p_reference text)
returns table(at timestamptz, action text, by_name text, by_office boolean, after jsonb, before jsonb)
language sql stable security definer
set search_path = ''
as $$
  with place as (
    select l.id, l.business_id, coalesce(l.client_sees_changes, b.client_sees_changes) as open
    from public.locations l join public.businesses b on b.id = l.business_id
    where l.id = p_location
  ), allowed as (
    select
      exists (select 1 from place p where p.business_id in (select private.my_businesses('{admin,driver}'))) as staff,
      exists (select 1 from place p where p.id in (select private.my_locations())) as client,
      coalesce((select p.open from place p), false) as open
  ), steps as (
    select a.id, a.at, a.action, a.membership_id, a.details -> 'after' as after
    from public.audit_log a
    join public.orders o on o.id = a.entity_id
    join place p on p.id = o.location_id and p.business_id = a.business_id
    where a.entity = 'order' and o.reference = p_reference
      and ((select staff from allowed) or (select client from allowed))
  ), framed as (
    select s.*,
      (select e.after from steps e where e.after is not null and (e.at, e.id) < (s.at, s.id) order by e.at desc, e.id desc limit 1) as before
    from steps s
  )
  select f.at, f.action,
    case when m.client_id is not null or (select staff from allowed) then m.name end,
    coalesce(m.client_id is null, true),
    f.after,
    f.before
  from framed f
  left join public.memberships m on m.id = f.membership_id
  where (select staff from allowed) or private.customer_sees_step(f.action, f.before, f.after, (select open from allowed))
  order by f.at, f.id
$$;
revoke execute on function public.order_history(uuid, text) from public, anon;
grant execute on function public.order_history(uuid, text) to authenticated, service_role;
