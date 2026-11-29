-- Drivers hear of orders that change what goes on the truck (decided 2026-11-29): a new order, its
-- lines changed, canceled, or its day moved. The sender tells them only of orders for today or
-- tomorrow, and of a change only when the lines differ from what they were last told
-- (core/notifications.ts). Every active driver hears for now; routes will narrow it to the driver
-- whose route the order's kitchen is on.

-- The events a notification may be about: the drivers' four join the chefs' and the office's.
create or replace function private.notification_event_ok(event text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed',
    'driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved'
  )
$$;

-- Each step on an order queues its events, now the drivers' too, with the day the order was for
-- before the step, so a move off today or tomorrow still reaches them.
create or replace function private.queue_notification_events()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  the_order uuid := case when new.entity = 'order' then new.entity_id end;
  events text[];
begin
  if new.action = 'issue_invoice' then
    select i.order_id into the_order from public.invoices i where i.id = new.entity_id;
  end if;
  if the_order is null then return new; end if;

  events := case new.action
    when 'submit_order' then array['order_new', 'driver_order_new']
    when 'change_order' then array['order_changed_by_chef', 'driver_order_changed']
    when 'ask_to_cancel' then array['cancel_requested']
    when 'issue_invoice' then array['order_confirmed']
    when 'edit_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'add_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'move_delivery' then array['delivery_moved', 'driver_delivery_moved']
    when 'cancel_order' then array['cancel_answered', 'driver_order_canceled']
    when 'keep_order' then array['cancel_answered']
    when 'record_delivery' then array['order_delivered', 'delivery_signed']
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
$$;
revoke execute on function private.queue_notification_events() from public, anon, authenticated;
