-- Favorites and reminders (owner, 2026-12-04).
--
-- A favorite is an order a location keeps under a name: its products and quantities, never prices
-- (those come from the price list when it is sent). It belongs to the location: everyone who may
-- order there sees it and may use, schedule, rename or remove it. With days, it is ready to send on
-- each from its time until the location orders that day or someone says "Not today"; it never sends
-- on its own. A reminder is one person's: on their days at their time, if their location has not
-- ordered that day, they are told. Days are weekdays (0 Sunday to 6 Saturday) on which an order is
-- placed; times are the business's own clock.
--
-- Signed-in people only read these tables (row-level security decides which rows); every change
-- goes through the functions below, called by the server for the person, which check the person
-- may place orders at the location.

create table public.favorite_orders (
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  -- [{ "product_id": uuid, "quantity": thousandths }], as an order's lines are asked.
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 300),
  days smallint[] not null default '{}' check (days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  ready_at time not null default '09:00',
  -- The order it was starred from, by its number, so that order shows its star.
  from_order text check (char_length(from_order) <= 20),
  made_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index favorite_orders_location on public.favorite_orders (location_id);

-- "Not today": a favorite set aside for one day.
create table public.favorite_skips (
  favorite_id uuid not null references public.favorite_orders (id) on delete cascade,
  day date not null,
  location_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (favorite_id, day)
);

-- Its own key, so the API never reads it as a link between people and locations.
create table public.order_reminders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  membership_id uuid not null references public.memberships (id) on delete cascade,
  location_id uuid not null,
  days smallint[] not null check (cardinality(days) between 1 and 7 and days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  remind_at time not null,
  updated_at timestamptz not null default now()
);
create unique index order_reminders_one on public.order_reminders (membership_id, location_id);

alter table public.favorite_orders enable row level security;
alter table public.favorite_skips enable row level security;
alter table public.order_reminders enable row level security;

grant select on public.favorite_orders to authenticated;
grant select on public.favorite_skips to authenticated;
grant select on public.order_reminders to authenticated;

create policy "A location's people read its favorites" on public.favorite_orders for select to authenticated
  using (location_id in (select private.my_locations()));
create policy "A location's people read its set-aside favorites" on public.favorite_skips for select to authenticated
  using (location_id in (select private.my_locations()));
create policy "Each person reads their own reminders" on public.order_reminders for select to authenticated
  using (membership_id in (select private.my_memberships()));

-- The location's business, when the person may place orders there; else refused.
create function private.ordering_business(p_user uuid, p_location uuid)
returns uuid
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  select l.business_id into v_business from public.locations l where l.id = p_location and l.active;
  if v_business is null or not private.can_at(p_user, v_business, p_location, 'orders.place') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return v_business;
end;
$$;
revoke execute on function private.ordering_business(uuid, uuid) from public, anon, authenticated;

-- Keeps a new favorite. Saving the same id again changes nothing, so a retry keeps one.
create function public.save_favorite(p_user uuid, p_id uuid, p_location uuid, p_name text, p_lines jsonb, p_from text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_business uuid := private.ordering_business(p_user, p_location);
begin
  if exists (select 1 from public.favorite_orders where id = p_id) then
    if not exists (select 1 from public.favorite_orders where id = p_id and location_id = p_location) then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
    return;
  end if;
  if (select count(*) from public.favorite_orders where location_id = p_location) >= 20 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  insert into public.favorite_orders (id, business_id, location_id, name, lines, from_order, made_by)
  values (p_id, v_business, p_location, btrim(p_name), p_lines, nullif(p_from, ''), p_user);
end;
$$;

-- Its name, days and time, whole each time.
create function public.set_favorite(p_user uuid, p_id uuid, p_name text, p_days smallint[], p_at time)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_location uuid;
begin
  select location_id into v_location from public.favorite_orders where id = p_id;
  if v_location is null then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  perform private.ordering_business(p_user, v_location);
  update public.favorite_orders
  set name = btrim(p_name), days = (select coalesce(array_agg(distinct d order by d), '{}') from unnest(p_days) d), ready_at = p_at, updated_at = now()
  where id = p_id;
end;
$$;

-- One already gone is not an error.
create function public.remove_favorite(p_user uuid, p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_location uuid;
begin
  select location_id into v_location from public.favorite_orders where id = p_id;
  if v_location is null then
    return;
  end if;
  perform private.ordering_business(p_user, v_location);
  delete from public.favorite_orders where id = p_id;
end;
$$;

-- "Not today", for the day given (the business's today, worked out by the server).
create function public.skip_favorite(p_user uuid, p_id uuid, p_day date)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_location uuid;
begin
  select location_id into v_location from public.favorite_orders where id = p_id;
  if v_location is null then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  perform private.ordering_business(p_user, v_location);
  insert into public.favorite_skips (favorite_id, day, location_id) values (p_id, p_day, v_location)
  on conflict do nothing;
end;
$$;

-- The person's reminder at a location; no days turns it off.
create function public.set_reminder(p_user uuid, p_location uuid, p_days smallint[], p_at time)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_business uuid := private.ordering_business(p_user, p_location);
  v_membership uuid;
begin
  select m.id into v_membership
  from public.memberships m join public.locations l on l.id = p_location and l.client_id = m.client_id
  where m.user_id = p_user and m.business_id = v_business and m.removed_at is null
  order by m.created_at limit 1;
  if v_membership is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_days is null or cardinality(p_days) = 0 then
    delete from public.order_reminders where membership_id = v_membership and location_id = p_location;
    return;
  end if;
  insert into public.order_reminders (business_id, membership_id, location_id, days, remind_at)
  values (v_business, v_membership, p_location, (select array_agg(distinct d order by d) from unnest(p_days) d), p_at)
  on conflict (membership_id, location_id) do update set days = excluded.days, remind_at = excluded.remind_at, updated_at = now();
end;
$$;

revoke execute on function public.save_favorite(uuid, uuid, uuid, text, jsonb, text) from public, anon, authenticated;
revoke execute on function public.set_favorite(uuid, uuid, text, smallint[], time) from public, anon, authenticated;
revoke execute on function public.remove_favorite(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.skip_favorite(uuid, uuid, date) from public, anon, authenticated;
revoke execute on function public.set_reminder(uuid, uuid, smallint[], time) from public, anon, authenticated;
grant execute on function public.save_favorite(uuid, uuid, uuid, text, jsonb, text) to service_role;
grant execute on function public.set_favorite(uuid, uuid, text, smallint[], time) to service_role;
grant execute on function public.remove_favorite(uuid, uuid) to service_role;
grant execute on function public.skip_favorite(uuid, uuid, date) to service_role;
grant execute on function public.set_reminder(uuid, uuid, smallint[], time) to service_role;

-- Two new notices for customers: the reminder to order, and a favorite ready to send.
create or replace function private.notification_event_ok(event text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'order_canceled_by_office',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed', 'invoice_issued', 'invoice_corrected',
    'driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved',
    'photo_ready', 'photo_failed',
    'order_reminder', 'favorite_ready'
  )
$$;
