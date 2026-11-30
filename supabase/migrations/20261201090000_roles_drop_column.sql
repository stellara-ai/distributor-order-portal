-- Roles and permissions, step A4c: the old role column goes. Since A1 to A4 every check asks the
-- person's role (`role_id`) for a permission; what was left of `memberships.role` only said whether
-- someone is one of a client's people, which `client_id` already says. So:
--
--   - a client's person is `client_id is not null`; the business's own people `client_id is null`;
--   - the office, in what it may see on a route, is whoever may open the office's orders;
--   - who may drive a route is one of the business's people whose role opens the driver's screens;
--   - adding or changing one of the business's people gives their role (`role_id`) directly.
--
-- The four checks the actions asked before A2 (office, staff, invoicing, settings editor) are no
-- longer called by anything, and go too. Each function rewritten in place keeps its body: only the
-- lines named here change, read from the function as it is in the database, and the migration stops
-- if any is not found the expected number of times.

create function private.rewrite_function(p_name text, p_old text, p_new text, p_times int default 1)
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
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> p_times then
    raise exception 'Function % does not hold the expected text % times', p_name, p_times;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

-- ---------------------------------------------------------------------------
-- Checks no longer called
-- ---------------------------------------------------------------------------

drop function private.office_member(uuid, uuid);
drop function private.settings_editor(uuid, uuid);
drop function private.staff_member(uuid, uuid);
drop function private.invoicing_member(uuid, uuid);

-- ---------------------------------------------------------------------------
-- A client's person, by their client
-- ---------------------------------------------------------------------------

select private.rewrite_function('save_chef_order', $o$and m.role = 'client' and m.removed_at is null$o$, $n$and m.client_id is not null and m.removed_at is null$n$);
select private.rewrite_function('location_signers', $o$where m.role = 'client' and m.removed_at is null$o$, $n$where m.client_id is not null and m.removed_at is null$n$);
select private.rewrite_function('order_history', $o$case when m.role = 'client' or$o$, $n$case when m.client_id is not null or$n$);
select private.rewrite_function('order_history', $o$coalesce(m.role <> 'client', true)$o$, $n$coalesce(m.client_id is null, true)$n$);
select private.rewrite_function('record_delivery', $o$who.role = 'client'$o$, $n$who.client_id is not null$n$, 3);
select private.rewrite_function('record_delivery', $o$who.role <> 'client'$o$, $n$who.client_id is null$n$);
select private.rewrite_function('change_client_member', $o$and m.role = 'client' and m.removed_at is null for update$o$, $n$and m.client_id is not null and m.removed_at is null for update$n$);
select private.rewrite_function('add_client_member', $o$and m.role = 'client' and m.client_id = p_client$o$, $n$and m.client_id = p_client$n$);
select private.rewrite_function(
  'add_client_member',
  $o$insert into public.memberships (business_id, user_id, role, client_id, all_locations, name, email, phone, language)
    values (p_business, p_member_user, 'client', p_client,$o$,
  $n$insert into public.memberships (business_id, user_id, client_id, all_locations, name, email, phone, language)
    values (p_business, p_member_user, p_client,$n$
);

-- ---------------------------------------------------------------------------
-- The driver's day: the business's own people; the office sees everything when not on a route
-- ---------------------------------------------------------------------------

select private.rewrite_function('my_stops', $o$and m.role in ('admin', 'driver') and m.removed_at is null$o$, $n$and m.client_id is null and m.removed_at is null$n$);
select private.rewrite_function('my_stops', $o$me.role = 'admin'$o$, $n$private.can(me.user_id, p_business, 'office.open')$n$);

-- Who may drive a route: one of the business's people whose role opens the driver's screens.
create or replace function private.route_driver_ok(p_business uuid, p_driver uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select p_driver is null or exists (
    select 1 from public.memberships m join public.roles r on r.id = m.role_id
    where m.id = p_driver and m.business_id = p_business and m.client_id is null and m.removed_at is null
      and 'drive.open' = any (r.permissions)
  )
$$;

-- ---------------------------------------------------------------------------
-- Roles given directly
-- ---------------------------------------------------------------------------

-- A role one of the business's own people may hold: the business's, with no ordering permission
-- (those act only for a client's people).
create function private.team_role_ok(p_business uuid, p_role uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.roles r where r.id = p_role and r.business_id = p_business
      and not r.permissions && array['order.open', 'orders.place', 'orders.change', 'deliveries.sign']
  )
$$;

-- Adds one of the business's people with their role; someone already there keeps their place.
drop function public.add_member(uuid, text, uuid, uuid, text, text, text, text, text);
create function public.add_member(p_user uuid, p_via text, p_business uuid, p_member_user uuid, p_role uuid, p_name text, p_email text, p_phone text, p_language text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'team.manage');
  made uuid;
begin
  if not private.team_role_ok(p_business, p_role) then raise exception 'invalid' using errcode = 'P0001'; end if;
  select m.id into made from public.memberships m
  where m.business_id = p_business and m.user_id = p_member_user and m.client_id is null and m.removed_at is null;
  if made is not null then return made; end if;
  insert into public.memberships (business_id, user_id, role_id, name, email, phone, language)
  values (p_business, p_member_user, p_role, p_name, lower(p_email), nullif(p_phone, ''), p_language)
  returning id into made;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'add_member', 'membership', made, jsonb_build_object('role', p_role, 'name', p_name));
  return made;
end;
$$;

-- Changes one of the business's people: name, phone and role, or takes them out. Someone always
-- keeps People and roles.
drop function public.change_member(uuid, text, uuid, uuid, text, text, text, boolean);
create function public.change_member(p_user uuid, p_via text, p_business uuid, p_member uuid, p_role uuid, p_name text, p_phone text, p_remove boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'team.manage');
  seen public.memberships;
begin
  select * into seen from public.memberships m
  where m.id = p_member and m.business_id = p_business and m.client_id is null and m.removed_at is null for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if not p_remove and not private.team_role_ok(p_business, p_role) then raise exception 'invalid' using errcode = 'P0001'; end if;
  update public.memberships m set
    role_id = case when p_remove then m.role_id else p_role end,
    name = p_name, phone = nullif(p_phone, ''),
    removed_at = case when p_remove then now() else null end
  where m.id = p_member;
  perform private.keeps_a_manager(p_business);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, case when p_remove then 'remove_member' else 'change_member' end, 'membership', p_member,
    jsonb_build_object('role', p_role, 'name', p_name));
end;
$$;

-- A person added without a role: a client's person is a Customer; one of the business's people
-- gets the least, Driver, until given another.
create or replace function private.default_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role_id is null then
    select r.id into new.role_id from public.roles r
    where r.business_id = new.business_id
      and r.ready = case when new.client_id is not null then 'customer' else 'driver' end;
  end if;
  return new;
end;
$$;

-- Removing a role no one holds: removed people who held it go back to a ready-made one.
select private.rewrite_function(
  'remove_role',
  $o$and r.ready = case m.role when 'admin' then 'admin' when 'driver' then 'driver' else 'customer' end)$o$,
  $n$and r.ready = case when m.client_id is not null then 'customer' else 'driver' end)$n$
);

-- A business created from now on starts with the ready-made roles, as every business has since A1.
create function private.seed_new_business()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.seed_roles(new.id);
  return new;
end;
$$;
revoke execute on function private.seed_new_business() from public, anon, authenticated;
create trigger businesses_seed_roles after insert on public.businesses
for each row execute function private.seed_new_business();

-- ---------------------------------------------------------------------------
-- The column itself
-- ---------------------------------------------------------------------------

alter table public.memberships drop constraint memberships_check;
alter table public.memberships drop constraint memberships_check1;
alter table public.memberships drop constraint memberships_role_check;
alter table public.memberships drop column role;
-- Only a client's person orders for all of their client's locations.
alter table public.memberships add constraint memberships_all_locations_client check (client_id is not null or not all_locations);

revoke execute on function
  private.team_role_ok(uuid, uuid),
  public.add_member(uuid, text, uuid, uuid, uuid, text, text, text, text),
  public.change_member(uuid, text, uuid, uuid, uuid, text, text, boolean)
from public, anon, authenticated;
grant execute on function
  private.team_role_ok(uuid, uuid),
  public.add_member(uuid, text, uuid, uuid, uuid, text, text, text, text),
  public.change_member(uuid, text, uuid, uuid, uuid, text, text, boolean)
to service_role;

drop function private.rewrite_function(text, text, text, int);
