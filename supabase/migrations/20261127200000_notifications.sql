-- Notifications, first part: where they are kept and who may read them. Which events exist, their
-- default channels per role and the app's own wording live in code (core/notifications.ts); these
-- tables hold what a business or a person changed, the outbox, and the devices push reaches.
-- Writing the outbox and sending it come in the next migration.

-- Values every table below shares.
create function private.notification_event_ok(event text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed'
  )
$$;

create function private.notification_channel_ok(channel text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select channel in ('in_app', 'email', 'push', 'sms', 'whatsapp')
$$;

-- The memberships of the person signed in, read as their owner so policies need not ask memberships again.
create function private.my_memberships()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.id from public.memberships m where m.user_id = (select auth.uid()) and m.removed_at is null
$$;

-- A business's own defaults: for an event and a role, a channel on or off (absent: the app's default).
create table public.notification_defaults (
  business_id uuid not null references public.businesses (id) on delete restrict,
  event text not null check (private.notification_event_ok(event)),
  role text not null check (role in ('admin', 'driver', 'client')),
  channel text not null check (private.notification_channel_ok(channel)),
  enabled boolean not null,
  primary key (business_id, event, role, channel)
);

-- A person's own choice, over the business's default.
create table public.notification_preferences (
  business_id uuid not null,
  membership_id uuid not null,
  event text not null check (private.notification_event_ok(event)),
  channel text not null check (private.notification_channel_ok(channel)),
  enabled boolean not null,
  primary key (membership_id, event, channel),
  foreign key (membership_id, business_id) references public.memberships (id, business_id) on delete cascade
);

-- A business's own wording, over the app's, per event, channel and language.
create table public.notification_templates (
  business_id uuid not null references public.businesses (id) on delete restrict,
  event text not null check (private.notification_event_ok(event)),
  channel text not null check (private.notification_channel_ok(channel)),
  language text not null check (language in ('en', 'es')),
  subject text check (char_length(subject) <= 200),
  body text not null check (char_length(body) between 1 and 2000),
  primary key (business_id, event, channel, language)
);

-- More places a location's chef notifications go: an email, a phone for texts, a WhatsApp number.
create table public.location_notification_addresses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  location_id uuid not null,
  channel text not null check (channel in ('email', 'sms', 'whatsapp')),
  address text not null check (char_length(address) between 3 and 254),
  language text not null default 'en' check (language in ('en', 'es')),
  unique (location_id, channel, address),
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete cascade
);

-- The outbox, and each person's in-app list. One row per notification per channel. The key is unique,
-- so a repeated action or a retry never sends twice.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  -- A person, or an address of a location (then membership_id is null).
  membership_id uuid,
  address text check (char_length(address) <= 254),
  event text not null check (private.notification_event_ok(event)),
  channel text not null check (private.notification_channel_ok(channel)),
  language text not null check (language in ('en', 'es')),
  order_id uuid,
  -- What the message needs: names, numbers, a link. Never prices a model wrote.
  payload jsonb not null default '{}' check (jsonb_typeof(payload) = 'object'),
  dedupe_key text not null unique check (char_length(dedupe_key) <= 300),
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed', 'skipped')),
  attempts smallint not null default 0 check (attempts >= 0),
  next_try_at timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz,
  error text check (char_length(error) <= 500),
  created_at timestamptz not null default now(),
  check (membership_id is not null or address is not null),
  foreign key (membership_id, business_id) references public.memberships (id, business_id) on delete cascade,
  foreign key (order_id, business_id) references public.orders (id, business_id) on delete restrict
);
create index on public.notifications (status, next_try_at) where status in ('waiting', 'failed');
create index on public.notifications (membership_id, created_at desc) where channel = 'in_app';

-- The devices a person's push notifications reach (the installed app on a phone or desk).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  membership_id uuid not null,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  foreign key (membership_id, business_id) references public.memberships (id, business_id) on delete cascade
);
create index on public.push_subscriptions (membership_id);

-- The business's choices that are not per event: the number texts go out from, WhatsApp on or off.
alter table public.business_settings
  add column notification_options jsonb not null default '{}' check (jsonb_typeof(notification_options) = 'object');

-- Reading. Every change goes through the server's use cases, so no table here is written by a person.
create policy "A person reads their own in-app notifications" on public.notifications for select to authenticated
  using (channel = 'in_app' and membership_id in (select private.my_memberships()));

create policy "A person reads their own choices" on public.notification_preferences for select to authenticated
  using (membership_id in (select private.my_memberships()));

create policy "A person reads their own devices" on public.push_subscriptions for select to authenticated
  using (membership_id in (select private.my_memberships()));

create policy "The office reads its business's defaults" on public.notification_defaults for select to authenticated
  using (business_id in (select private.my_businesses(array['admin'])));

create policy "The office reads its business's wording" on public.notification_templates for select to authenticated
  using (business_id in (select private.my_businesses(array['admin'])));

create policy "The office reads its locations' addresses" on public.location_notification_addresses for select to authenticated
  using (business_id in (select private.my_businesses(array['admin'])));

-- The in-app list updates live: a new notification reaches its reader through Realtime, under the same policy.
alter publication supabase_realtime add table public.notifications;
