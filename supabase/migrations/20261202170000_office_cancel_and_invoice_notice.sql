-- The business cancels an order itself (owner, 2026-12-02): until now only a customer's request,
-- accepted by the office, could cancel one. The office may cancel a sent order not yet invoiced,
-- saying why; the reason is kept on the order and told to the customer ("LAMO canceled order 1052.
-- Reason: out of stock.") and the drivers. Two new notices: the customer's "canceled by the
-- business", which a business cannot turn off per location, and the office's "invoice issued",
-- for whoever subscribes (billing staff).

alter table public.orders add column cancel_reason text check (char_length(cancel_reason) between 1 and 200);

create function private.rewrite_function(p_name text, p_old text, p_new text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = p_name;
  if definition is null then raise exception 'Function % not found', p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function % does not hold the expected text exactly once', p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

-- The office's own cancel, beside its answer to a customer's request.
select private.rewrite_function('save_office_order',
  $old$if p_action not in ('edit_line', 'add_line', 'cancel_order', 'keep_order', 'move_delivery') then$old$,
  $new$if p_action not in ('edit_line', 'add_line', 'cancel_order', 'keep_order', 'move_delivery', 'office_cancel') then$new$);
select private.rewrite_function('save_office_order',
  $old$(p_action in ('cancel_order', 'keep_order', 'move_delivery') and seen.status <> 'sent')$old$,
  $new$(p_action in ('cancel_order', 'keep_order', 'move_delivery', 'office_cancel') and seen.status <> 'sent')
    or (p_action = 'office_cancel' and coalesce(char_length(p_order ->> 'cancel_reason'), 0) not between 1 and 200)$new$);
select private.rewrite_function('save_office_order',
  $old$status = case when p_action = 'cancel_order' then 'canceled' else seen.status end,$old$,
  $new$status = case when p_action in ('cancel_order', 'office_cancel') then 'canceled' else seen.status end,
    cancel_reason = case when p_action = 'office_cancel' then p_order ->> 'cancel_reason' else o.cancel_reason end,$new$);
select private.rewrite_function('save_office_order',
  $old$jsonb_build_object('reference', seen.reference, 'before', to_jsonb(seen)));$old$,
  $new$jsonb_build_object('reference', seen.reference, 'before', to_jsonb(seen))
      || case when p_action = 'office_cancel' then jsonb_build_object('reason', p_order ->> 'cancel_reason') else '{}'::jsonb end);$new$);

drop function private.rewrite_function(text, text, text);

-- The events a notification may be about, now with the two new ones.
create or replace function private.notification_event_ok(event text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'order_canceled_by_office',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed', 'invoice_issued',
    'driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved',
    'photo_ready', 'photo_failed'
  )
$$;

-- Each step queues its events: the office's own cancel tells the customer and the drivers, with its
-- reason (in the step's details); an invoice issued tells the office too.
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
    when 'issue_invoice' then array['order_confirmed', 'invoice_issued']
    when 'edit_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'add_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'move_delivery' then array['delivery_moved', 'driver_delivery_moved']
    when 'cancel_order' then array['cancel_answered', 'driver_order_canceled']
    when 'office_cancel' then array['order_canceled_by_office', 'driver_order_canceled']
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

-- A customer sees the business's cancel in their order's history, as they see their own.
create or replace function private.customer_sees_step(p_action text, p_before jsonb, p_after jsonb, p_changes_shown boolean)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_action in ('submit_order', 'change_order', 'ask_to_cancel', 'withdraw_cancel', 'keep_order', 'cancel_order', 'office_cancel', 'confirm_order', 'move_delivery', 'record_delivery')
    or (p_action in ('add_line', 'edit_line') and p_changes_shown and not private.only_prices_changed(p_before, p_after))
$$;
