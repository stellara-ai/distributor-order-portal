-- Two kinds of notice made by the clock, not by a step (owner, 2026-12-08): an order still not
-- delivered once its delivery day is over (to the office and drivers; customers off at first), and
-- an invoice past due (the day it falls due, then each week while it is owed: the office in the app;
-- the client's billing contacts off at first). Rewritten from the live definitions.

create or replace function private.order_event_ok(p_event text) returns boolean language sql immutable set search_path = '' as $$
  select p_event in ('ordered', 'changed', 'products_changed', 'day_changed', 'cancel_asked', 'kept', 'canceled', 'canceled_by_business',
    'invoiced', 'invoice_undone', 'invoice_corrected', 'delivered', 'delivery_late', 'signed_for_you', 'payment', 'payment_taken_off', 'credit',
    'payment_overdue', 'payment_still_overdue', 'not_invoiced', 'order_reminder', 'favorite_ready')
$$;

create or replace function private.notification_event_ok(event text) returns boolean language sql immutable set search_path = '' as $$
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
    'payment_overdue', 'customer_payment_overdue', 'payment_still_overdue', 'customer_payment_still_overdue'
  )
$$;

-- What the clock has already looked at, by its key, whether or not anyone was told: so a notice
-- nobody hears is not worked out again every minute. Only the server reads and writes it.
create table public.notification_checks (
  key text primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  checked_at timestamptz not null default now()
);
alter table public.notification_checks enable row level security;
revoke all on public.notification_checks from anon, authenticated;
grant all on public.notification_checks to service_role;
create index notification_checks_business on public.notification_checks (business_id);
