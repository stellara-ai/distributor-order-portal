-- Team and account events (owner, 2026-12-08): someone added to or removed from the team, a role saved
-- or removed, a person's role changed, the Votel key added or replaced, and messaging setup changed.
-- Told to whoever manages the team (team.manage) or the business's settings (settings.manage), in the
-- app and by email at first; no order is behind them, so a queued event may have none.
--
-- Every step the history writes is now named in one place, private.audit_action_ok, checked on each
-- row: a new step fails until it is named there, and the app's test then asks whether it tells anyone.
--
-- Functions are rewritten from their definitions in the database; the migration stops if a line is
-- not where expected.

-- An event with no order: the team's and the account's.
alter table public.notification_events alter column order_id drop not null;
alter table public.notification_events drop constraint notification_events_audit_id_event_order_key;
alter table public.notification_events add constraint notification_events_audit_id_event_order_key unique nulls not distinct (audit_id, event, order_id);

create or replace function private.order_event_ok(p_event text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_event in ('ordered', 'changed', 'products_changed', 'day_changed', 'cancel_asked', 'cancel_withdrawn', 'kept', 'canceled', 'canceled_by_business',
    'invoiced', 'invoice_undone', 'invoice_voided', 'invoice_corrected', 'delivered', 'delivery_late', 'signed_for_you', 'payment', 'payment_taken_off',
    'credit', 'credit_voided', 'payment_overdue', 'payment_still_overdue', 'not_invoiced', 'order_reminder', 'favorite_ready',
    'team_member_added', 'team_member_removed', 'role_changed', 'person_role_changed', 'account_key_changed', 'messaging_changed')
$$;

create or replace function private.notification_event_ok(event text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'order_canceled_by_office',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed', 'invoice_issued', 'invoice_corrected',
    'driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved',
    'photo_ready', 'photo_failed',
    'order_reminder', 'favorite_ready',
    'signed_for_you',
    'statements_ready', 'statements_sent', 'statement_failed',
    'order_kept', 'invoice_taken_back', 'payment_recorded', 'payment_reversed', 'credit_changed',
    'colleague_ordered', 'colleague_changed', 'colleague_cancel_asked',
    'customer_invoice_taken_back', 'customer_payment', 'customer_payment_taken_off', 'customer_credit',
    'delivery_late', 'driver_delivery_late', 'customer_delivery_late',
    'payment_overdue', 'customer_payment_overdue', 'payment_still_overdue', 'customer_payment_still_overdue',
    'cancel_withdrawn', 'colleague_cancel_withdrawn', 'invoice_voided', 'customer_invoice_voided', 'credit_voided', 'customer_credit_voided',
    'team_member_added', 'team_member_removed', 'role_changed', 'person_role_changed', 'account_key_changed', 'messaging_changed'
  )
$$;

create or replace function private.event_of_step(p_action text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_action = 'submit_order' then 'ordered'
    when p_action = 'change_order' then 'changed'
    when p_action in ('edit_line', 'add_line') then 'products_changed'
    when p_action = 'move_delivery' then 'day_changed'
    when p_action = 'ask_to_cancel' then 'cancel_asked'
    when p_action = 'withdraw_cancel' then 'cancel_withdrawn'
    when p_action = 'keep_order' then 'kept'
    when p_action = 'cancel_order' then 'canceled'
    when p_action = 'office_cancel' then 'canceled_by_business'
    when p_action in ('confirm_order', 'issue_invoice') then 'invoiced'
    when p_action = 'undo_confirm' then 'invoice_undone'
    when p_action = 'void_invoice' then 'invoice_voided'
    when p_action in ('open_revision', 'reissue_invoice', 'revise_invoice') then 'invoice_corrected'
    when p_action = 'record_delivery' then 'delivered'
    when p_action = 'payment_applied' then 'payment'
    when p_action = 'payment_reversed' then 'payment_taken_off'
    when p_action = 'credit_memo_issued' then 'credit'
    when p_action = 'credit_memo_voided' then 'credit_voided'
    when p_action = 'add_member' then 'team_member_added'
    when p_action = 'remove_member' then 'team_member_removed'
    when p_action in ('save_role', 'remove_role') then 'role_changed'
    when p_action in ('set_member_role', 'change_member') then 'person_role_changed'
    when p_action in ('add_business_secret', 'replace_business_secret') then 'account_key_changed'
    when p_action = 'set_business_messaging' then 'messaging_changed'
  end
$$;

-- Every step the history writes. A new one fails until it is named here (core/events.ts says whom it tells).
create function private.audit_action_ok(p_action text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_action in (
    -- Orders
    'submit_order', 'change_order', 'ask_to_cancel', 'withdraw_cancel', 'edit_line', 'add_line', 'cancel_order', 'keep_order',
    'move_delivery', 'office_cancel', 'confirm_order', 'undo_confirm', 'handle_look', 'record_delivery', 'print_invoice', 'see_as_customer',
    -- Invoices
    'issue_invoice', 'revise_invoice', 'reissue_invoice', 'void_invoice', 'open_revision',
    -- Money
    'record_payment', 'apply_payment', 'reverse_payment', 'reverse_application', 'issue_credit_memo', 'void_credit_memo', 'opening_balance',
    'prepare_statement', 'send_statement', 'cancel_statement',
    -- The team
    'add_member', 'change_member', 'remove_member', 'set_member_role', 'set_location_role', 'set_person_channels',
    'add_client_member', 'change_client_member', 'save_role', 'remove_role',
    -- The account and its settings
    'add_business_secret', 'replace_business_secret', 'set_business_messaging', 'change_settings', 'save_delivery_times',
    'save_event_settings', 'save_tell_everyone',
    -- Customers
    'save_client', 'save_client_settings', 'change_billing_contacts', 'save_signing_choices', 'save_location', 'assign_price_list', 'move_stop_for_day',
    -- Catalog and prices
    'save_product', 'import_products', 'request_product_photo', 'finish_product_photo', 'answer_product_photo', 'set_product_photo',
    'remove_product_photo', 'save_price_list', 'remove_price_list', 'set_prices', 'save_price',
    -- Routes and printers
    'save_route', 'remove_route', 'set_route_stops', 'set_day_driver', 'save_printer', 'remove_printer'
  )
$$;
grant execute on function private.audit_action_ok(text) to service_role;
alter table public.audit_log add constraint audit_log_action_named check (private.audit_action_ok(action));

create function private.rewrite_in(p_schema text, p_name text, p_old text, p_new text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = p_schema and p.proname = p_name;
  if definition is null then raise exception 'Function %.% not found', p_schema, p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function %.% does not hold the expected text exactly once', p_schema, p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

-- A person's role before the change, so a save that leaves it tells no one.
select private.rewrite_in('public', 'change_member',
  $old$jsonb_build_object('role', p_role, 'name', p_name));$old$,
  $new$jsonb_build_object('role', p_role, 'was_role', seen.role_id, 'name', p_name));$new$);
select private.rewrite_in('public', 'set_member_role',
  $old$jsonb_build_object('role', p_role));$old$,
  $new$jsonb_build_object('role', p_role, 'was_role', seen.role_id));$new$);

-- A removed role is gone: its step keeps its name.
select private.rewrite_in('public', 'remove_role',
  $old$  who uuid := private.require(p_user, p_business, 'team.manage');
begin$old$,
  $new$  who uuid := private.require(p_user, p_business, 'team.manage');
  gone text;
begin$new$);
select private.rewrite_in('public', 'remove_role',
  $old$delete from public.roles r where r.id = p_role and r.business_id = p_business and r.ready is null;$old$,
  $new$delete from public.roles r where r.id = p_role and r.business_id = p_business and r.ready is null returning r.name into gone;$new$);
select private.rewrite_in('public', 'remove_role',
  $old$insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id)
  values (p_business, who, p_via, 'remove_role', 'role', p_role);$old$,
  $new$insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'remove_role', 'role', p_role, jsonb_build_object('name', gone));$new$);

-- The team's and the account's steps: no order behind them. A customer's people are the clients' own,
-- managed under Clients, and tell no one; nor does a save that leaves a person's role as it was.
select private.rewrite_in('private', 'queue_notification_events',
  $old$begin
  -- Money: each order a payment reached or left$old$,
  $new$begin
  if new.action in ('add_member', 'remove_member', 'change_member', 'set_member_role', 'save_role', 'remove_role',
      'add_business_secret', 'replace_business_secret', 'set_business_messaging') then
    if new.entity = 'membership' and exists (select 1 from public.memberships m where m.id = new.entity_id and m.client_id is not null) then return new; end if;
    if new.action in ('change_member', 'set_member_role') and (new.details ->> 'role') is not distinct from (new.details ->> 'was_role') then return new; end if;
    insert into public.notification_events (business_id, audit_id, event, order_id, actor_membership_id, details)
    values (new.business_id, new.id, private.event_of_step(new.action), null, new.membership_id,
      jsonb_build_object('action', new.action, 'entity_id', new.entity_id) || (coalesce(new.details, '{}'::jsonb) - 'before' - 'after'))
    on conflict (audit_id, event, order_id) do nothing;
    return new;
  end if;

  -- Money: each order a payment reached or left$new$);

drop function private.rewrite_in(text, text, text, text);
