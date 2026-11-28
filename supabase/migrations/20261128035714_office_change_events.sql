-- The office's changes to an order's lines (a quantity, a price, a removal, a substitute, an added
-- product) tell the chef "changed by the office". Each line saved is its own audited step; the
-- sender waits until five minutes after the last one and tells them once (core/notifications.ts).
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
    when 'submit_order' then array['order_new']
    when 'change_order' then array['order_changed_by_chef']
    when 'ask_to_cancel' then array['cancel_requested']
    when 'issue_invoice' then array['order_confirmed']
    when 'edit_line' then array['order_changed_by_office']
    when 'add_line' then array['order_changed_by_office']
    when 'move_delivery' then array['delivery_moved']
    when 'cancel_order' then array['cancel_answered']
    when 'keep_order' then array['cancel_answered']
    when 'record_delivery' then array['order_delivered', 'delivery_signed']
    else array[]::text[]
  end;

  insert into public.notification_events (business_id, audit_id, event, order_id, actor_membership_id, details)
  select new.business_id, new.id, e, the_order, new.membership_id, jsonb_build_object('action', new.action) || (new.details - 'after' - 'before')
  from unnest(events) as e
  on conflict (audit_id, event) do nothing;
  return new;
end;
$$;
revoke execute on function private.queue_notification_events() from public, anon, authenticated;
