-- Routes (decided 2026-11-29): a named list of kitchens tied to one driver. A kitchen is on one
-- route, the same every day; for one day a stop can go to another route, or a whole route to
-- another driver. A driver sees, loads, delivers and hears of their route's orders; a kitchen on no
-- route is everyone's, and the office sees it as a to-do. Only the office changes routes.
--
-- Routes say who works on what; they are not a wall. Staff read the business's orders as before.

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  -- Null once that person no longer works there: the route waits for a driver.
  driver_id uuid,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (driver_id, business_id) references public.memberships (id, business_id) on delete set null (driver_id)
);
create unique index on public.routes (business_id, lower(name));
create index on public.routes (driver_id);

-- A kitchen's usual route, and its place along it. One route per kitchen, by the key.
create table public.route_stops (
  location_id uuid primary key,
  route_id uuid not null,
  business_id uuid not null,
  position integer not null check (position >= 0),
  foreign key (route_id, business_id) references public.routes (id, business_id) on delete cascade,
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete cascade
);
create index on public.route_stops (route_id, position);

-- For one day, a whole route driven by someone else.
create table public.route_day_drivers (
  route_id uuid not null,
  day date not null,
  business_id uuid not null,
  driver_id uuid not null,
  primary key (route_id, day),
  foreign key (route_id, business_id) references public.routes (id, business_id) on delete cascade,
  foreign key (driver_id, business_id) references public.memberships (id, business_id) on delete cascade
);

-- For one day, one kitchen on another route.
create table public.route_day_stops (
  location_id uuid not null,
  day date not null,
  business_id uuid not null,
  route_id uuid not null,
  primary key (location_id, day),
  foreign key (route_id, business_id) references public.routes (id, business_id) on delete cascade,
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete cascade
);

alter table public.routes enable row level security;
alter table public.route_stops enable row level security;
alter table public.route_day_drivers enable row level security;
alter table public.route_day_stops enable row level security;
grant select on public.routes, public.route_stops, public.route_day_drivers, public.route_day_stops to authenticated;

-- The office and the drivers read them; clients never do. Written only by the functions below.
create policy "Staff read the routes" on public.routes for select to authenticated
  using (business_id in (select private.my_businesses('{admin,driver}')));
create policy "Staff read the routes' stops" on public.route_stops for select to authenticated
  using (business_id in (select private.my_businesses('{admin,driver}')));
create policy "Staff read the day's drivers" on public.route_day_drivers for select to authenticated
  using (business_id in (select private.my_businesses('{admin,driver}')));
create policy "Staff read the day's moved stops" on public.route_day_stops for select to authenticated
  using (business_id in (select private.my_businesses('{admin,driver}')));

-- ---------------------------------------------------------------------------
-- Who drives what on a day
-- ---------------------------------------------------------------------------

-- A kitchen's route on a day: the day's move, else its usual route, else none.
create function private.route_for(p_location uuid, p_day date)
returns uuid
language sql stable
set search_path = ''
as $$
  select coalesce(
    (select d.route_id from public.route_day_stops d where d.location_id = p_location and d.day = p_day),
    (select s.route_id from public.route_stops s where s.location_id = p_location)
  )
$$;

-- A route's driver on a day: the day's driver, else its own.
create function private.driver_for(p_route uuid, p_day date)
returns uuid
language sql stable
set search_path = ''
as $$
  select coalesce(
    (select d.driver_id from public.route_day_drivers d where d.route_id = p_route and d.day = p_day),
    (select r.driver_id from public.routes r where r.id = p_route)
  )
$$;

-- What the person signed in works on that day: the kitchens of the routes they drive, the kitchens
-- on no route (everyone's), whether the business has routes at all, and who they are. Someone in the
-- office who drives no route sees every kitchen.
create function public.my_stops(p_business uuid, p_day date)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me public.memberships;
  routed boolean;
  mine uuid[];
  unrouted uuid[];
begin
  select * into me from public.memberships m
  where m.user_id = (select auth.uid()) and m.business_id = p_business and m.role in ('admin', 'driver') and m.removed_at is null;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  routed := exists (select 1 from public.routes r where r.business_id = p_business);
  select coalesce(array_agg(l.id), '{}') into mine from public.locations l
  where l.business_id = p_business and private.driver_for(private.route_for(l.id, p_day), p_day) = me.id;
  select coalesce(array_agg(l.id), '{}') into unrouted from public.locations l
  where l.business_id = p_business and l.active and private.route_for(l.id, p_day) is null;

  return jsonb_build_object(
    'me', me.id,
    'routed', routed,
    'everything', not routed or (me.role = 'admin' and cardinality(mine) = 0),
    'mine', to_jsonb(mine),
    'unrouted', to_jsonb(unrouted)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Changing routes: the office only
-- ---------------------------------------------------------------------------

-- Someone who may drive: a driver, or someone in the office who also drives.
create function private.route_driver_ok(p_business uuid, p_driver uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select p_driver is null or exists (
    select 1 from public.memberships m
    where m.id = p_driver and m.business_id = p_business and m.role in ('admin', 'driver') and m.removed_at is null
  )
$$;

-- Makes a route, or renames it and changes its driver. Gives its id.
create function public.save_route(p_user uuid, p_via text, p_business uuid, p_route uuid, p_name text, p_driver uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  saved uuid;
begin
  if not private.route_driver_ok(p_business, p_driver) then raise exception 'invalid' using errcode = 'P0001'; end if;
  if p_route is null then
    insert into public.routes (business_id, name, driver_id) values (p_business, trim(p_name), p_driver) returning id into saved;
  else
    update public.routes r set name = trim(p_name), driver_id = p_driver
    where r.id = p_route and r.business_id = p_business returning r.id into saved;
    if saved is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_route', 'route', saved, jsonb_build_object('name', trim(p_name), 'driver', p_driver));
  return saved;
end;
$$;

-- Takes a route away; its kitchens are on no route until the office places them.
create function public.remove_route(p_user uuid, p_via text, p_business uuid, p_route uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
begin
  delete from public.routes r where r.id = p_route and r.business_id = p_business;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id)
  values (p_business, who, p_via, 'remove_route', 'route', p_route);
end;
$$;

-- The route's kitchens in their usual order. A kitchen on another route moves to this one; one left
-- out is on no route. Each kitchen once, the business's only.
create function public.set_route_stops(p_user uuid, p_via text, p_business uuid, p_route uuid, p_locations uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
begin
  if not exists (select 1 from public.routes r where r.id = p_route and r.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if cardinality(p_locations) > 500 then raise exception 'invalid' using errcode = 'P0001'; end if;

  delete from public.route_stops s where s.route_id = p_route and not (s.location_id = any (p_locations));
  insert into public.route_stops (location_id, route_id, business_id, position)
  select first.id, p_route, p_business, row_number() over (order by first.position) - 1
  from (
    select wanted.id, min(wanted.position) as position
    from unnest(p_locations) with ordinality as wanted (id, position)
    where exists (select 1 from public.locations l where l.id = wanted.id and l.business_id = p_business)
    group by wanted.id
  ) as first
  on conflict (location_id) do update set route_id = excluded.route_id, position = excluded.position;

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'set_route_stops', 'route', p_route, jsonb_build_object('locations', to_jsonb(p_locations)));
end;
$$;

-- For one day, someone else drives the route; no one named, and the route's own driver drives.
create function public.set_day_driver(p_user uuid, p_via text, p_business uuid, p_route uuid, p_day date, p_driver uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
begin
  if not exists (select 1 from public.routes r where r.id = p_route and r.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if not private.route_driver_ok(p_business, p_driver) then raise exception 'invalid' using errcode = 'P0001'; end if;
  if p_driver is null then
    delete from public.route_day_drivers d where d.route_id = p_route and d.day = p_day;
  else
    insert into public.route_day_drivers (route_id, day, business_id, driver_id) values (p_route, p_day, p_business, p_driver)
    on conflict (route_id, day) do update set driver_id = excluded.driver_id;
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'set_day_driver', 'route', p_route, jsonb_build_object('day', p_day, 'driver', p_driver));
end;
$$;

-- For one day, a kitchen goes on another route; no route named, and it is back on its own.
create function public.move_stop_for_day(p_user uuid, p_via text, p_business uuid, p_location uuid, p_day date, p_route uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
begin
  if not exists (select 1 from public.locations l where l.id = p_location and l.business_id = p_business)
    or (p_route is not null and not exists (select 1 from public.routes r where r.id = p_route and r.business_id = p_business))
  then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if p_route is null then
    delete from public.route_day_stops d where d.location_id = p_location and d.day = p_day;
  else
    insert into public.route_day_stops (location_id, day, business_id, route_id) values (p_location, p_day, p_business, p_route)
    on conflict (location_id, day) do update set route_id = excluded.route_id;
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'move_stop_for_day', 'location', p_location, jsonb_build_object('day', p_day, 'route', p_route));
end;
$$;

-- ---------------------------------------------------------------------------
-- The order of stops: each person's own for the day, as each drives their own route
-- ---------------------------------------------------------------------------

alter table public.stop_orders add column membership_id uuid;
update public.stop_orders set membership_id = updated_by;
alter table public.stop_orders alter column membership_id set not null;
alter table public.stop_orders drop constraint stop_orders_pkey;
alter table public.stop_orders add primary key (business_id, day, membership_id);
alter table public.stop_orders add foreign key (membership_id) references public.memberships (id) on delete cascade;

create or replace function public.set_stop_order(p_user uuid, p_business uuid, p_day date, p_locations uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.staff_member(p_user, p_business);
  kept uuid[];
begin
  select coalesce(array_agg(first.id order by first.position), '{}') into kept
  from (
    select wanted.id, min(wanted.position) as position
    from unnest(p_locations) with ordinality as wanted (id, position)
    where exists (select 1 from public.locations l where l.id = wanted.id and l.business_id = p_business)
    group by wanted.id
  ) as first;

  insert into public.stop_orders (business_id, day, membership_id, location_ids, updated_by)
  values (p_business, p_day, who, kept, who)
  on conflict (business_id, day, membership_id) do update
    set location_ids = excluded.location_ids, updated_by = excluded.updated_by, updated_at = now()
    where public.stop_orders.location_ids is distinct from excluded.location_ids;
end;
$$;

revoke execute on function
  private.route_for(uuid, date),
  private.driver_for(uuid, date),
  private.route_driver_ok(uuid, uuid),
  public.my_stops(uuid, date),
  public.save_route(uuid, text, uuid, uuid, text, uuid),
  public.remove_route(uuid, text, uuid, uuid),
  public.set_route_stops(uuid, text, uuid, uuid, uuid[]),
  public.set_day_driver(uuid, text, uuid, uuid, date, uuid),
  public.move_stop_for_day(uuid, text, uuid, uuid, date, uuid)
from public, anon, authenticated;
grant execute on function public.my_stops(uuid, date) to authenticated;
grant execute on function
  private.route_for(uuid, date),
  private.driver_for(uuid, date),
  private.route_driver_ok(uuid, uuid),
  public.save_route(uuid, text, uuid, uuid, text, uuid),
  public.remove_route(uuid, text, uuid, uuid),
  public.set_route_stops(uuid, text, uuid, uuid, uuid[]),
  public.set_day_driver(uuid, text, uuid, uuid, date, uuid),
  public.move_stop_for_day(uuid, text, uuid, uuid, date, uuid)
to service_role;
