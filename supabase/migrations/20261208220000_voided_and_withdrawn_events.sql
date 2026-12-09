-- Three steps become events of their own (owner, 2026-12-08), each starting as the event it was part of:
-- a credit memo voided (was part of "Credit memo"), a cancel request withdrawn (was part of "Cancel asked")
-- and an invoice voided (was part of "Invoice corrected"). A withdrawn request and a voided invoice now
-- tell people: before, those steps queued nothing. The trigger is rewritten from its definition in the
-- database; the migration stops if a line is not where expected.

create or replace function private.order_event_ok(p_event text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_event in ('ordered', 'changed', 'products_changed', 'day_changed', 'cancel_asked', 'cancel_withdrawn', 'kept', 'canceled', 'canceled_by_business',
    'invoiced', 'invoice_undone', 'invoice_voided', 'invoice_corrected', 'delivered', 'delivery_late', 'signed_for_you', 'payment', 'payment_taken_off',
    'credit', 'credit_voided', 'payment_overdue', 'payment_still_overdue', 'not_invoiced', 'order_reminder', 'favorite_ready')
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
    'cancel_withdrawn', 'colleague_cancel_withdrawn', 'invoice_voided', 'customer_invoice_voided', 'credit_voided', 'customer_credit_voided'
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
  end
$$;

-- Each new event starts where its old one stands: every level's answers and every person's choices.
insert into public.event_settings (business_id, client_id, location_id, side, event, setting, value, changed_at)
select s.business_id, s.client_id, s.location_id, s.side, pair.new_event, s.setting, s.value, s.changed_at
from public.event_settings s
join (values ('credit', 'credit_voided'), ('cancel_asked', 'cancel_withdrawn'), ('invoice_corrected', 'invoice_voided')) as pair (old_event, new_event)
  on pair.old_event = s.event
on conflict do nothing;

insert into public.event_choices (business_id, membership_id, event, channel, value)
select c.business_id, c.membership_id, pair.new_event, c.channel, c.value
from public.event_choices c
join (values ('credit', 'credit_voided'), ('cancel_asked', 'cancel_withdrawn'), ('invoice_corrected', 'invoice_voided')) as pair (old_event, new_event)
  on pair.old_event = c.event
on conflict do nothing;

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

select private.rewrite_in('private', 'queue_notification_events',
  $old$from unnest(array['credit_changed', 'customer_credit']) as e$old$,
  $new$from unnest(case when new.action = 'void_credit_memo' then array['credit_voided', 'customer_credit_voided'] else array['credit_changed', 'customer_credit'] end) as e$new$);

select private.rewrite_in('private', 'queue_notification_events',
  $old$when 'ask_to_cancel' then array['cancel_requested', 'colleague_cancel_asked']$old$,
  $new$when 'ask_to_cancel' then array['cancel_requested', 'colleague_cancel_asked']
    when 'withdraw_cancel' then array['cancel_withdrawn', 'colleague_cancel_withdrawn']
    -- Told only if nothing follows it within a sitting: a reissue or a cancel says it better (core/notifications.ts).
    when 'void_invoice' then array['invoice_voided', 'customer_invoice_voided']$new$);

drop function private.rewrite_in(text, text, text, text);
