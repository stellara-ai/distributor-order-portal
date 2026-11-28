-- Notifications, second part: which events a business lets its chefs subscribe to; and every order step
-- that should tell someone becomes an event, in the same
-- transaction as the step (from the audit record each step already writes); the sender takes what is
-- due, and is woken by the database's clock once it is deployed. Who gets each event, on which channels and in which language is worked
-- out by the sender in code (core/notifications.ts) from the app's defaults, the business's and each
-- person's choices; the outbox it fills is `notifications` (previous migration).

-- Which events a business lets its chefs subscribe to, and a location's own answer where it differs
-- (location null: the whole business). Absent: the app's default, every chef event. The office is told
-- of every office event; a chef only of the allowed ones they are subscribed to. A location that does
-- not show its chefs the history of changes is never offered "changed by the office" (worked out with
-- the history setting in code).
create table public.notification_allowances (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  location_id uuid,
  event text not null check (event in ('order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered')),
  allowed boolean not null,
  unique nulls not distinct (business_id, location_id, event),
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete cascade
);
alter table public.notification_allowances enable row level security;

create policy "The office reads what its chefs may subscribe to" on public.notification_allowances for select to authenticated
  using (business_id in (select private.my_businesses(array['admin'])));

create policy "A chef reads what their locations allow" on public.notification_allowances for select to authenticated
  using (location_id is null and business_id in (select private.my_businesses(array['client'])) or location_id in (select private.my_locations()));

create table public.notification_events (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete restrict,
  audit_id bigint not null references public.audit_log (id) on delete restrict,
  event text not null check (private.notification_event_ok(event)),
  order_id uuid not null,
  -- Who did it: they are never told about their own step.
  actor_membership_id uuid,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now(),
  -- When the sender worked out its notifications; null while waiting.
  expanded_at timestamptz,
  unique (audit_id, event),
  foreign key (order_id, business_id) references public.orders (id, business_id) on delete restrict
);
create index on public.notification_events (created_at) where expanded_at is null;
-- Only the server reads and writes events: row-level security on, no policies.
alter table public.notification_events enable row level security;

-- Which events an audited step makes. A confirmation is told when its invoice is issued (after the time to
-- undo), never at the press, so nobody hears of a confirmation that was then taken back.
create function private.queue_notification_events()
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

create trigger audit_queues_notifications after insert on public.audit_log
for each row execute function private.queue_notification_events();

-- The sender takes what is due, a few at a time; two senders never take the same one.
create function public.claim_notifications(p_limit integer default 50)
returns setof public.notifications
language sql security definer
set search_path = ''
as $$
  update public.notifications n set status = 'sending', attempts = n.attempts + 1
  where n.id in (
    select id from public.notifications
    where status in ('waiting', 'failed') and next_try_at <= now() and channel <> 'in_app' and attempts < 6
    order by next_try_at
    limit greatest(1, least(p_limit, 200))
    for update skip locked
  )
  returning n.*
$$;

-- Wakes the sender, as the invoice worker is woken, with the same worker secret kept in the vault.
create function private.wake_notification_worker()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  address text;
  secret text;
begin
  select s.decrypted_secret into address from vault.decrypted_secrets s where s.name = 'project_url';
  select s.decrypted_secret into secret from vault.decrypted_secrets s where s.name = 'invoice_worker';
  if address is null or secret is null then return; end if;
  perform net.http_post(
    url := address || '/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 50000
  );
end;
$$;

revoke execute on function public.claim_notifications(integer), private.wake_notification_worker() from public, anon, authenticated;

-- The clock starts calling it when the `notify` function is deployed (a later migration), so it never
-- calls an address that is not there yet.
