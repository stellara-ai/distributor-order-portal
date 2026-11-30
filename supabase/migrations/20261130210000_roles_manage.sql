-- Roles and permissions, step A4a: the office manages roles and gives each person one.
--
-- First a fix: since A1 everyone needs a role, but adding someone (Users, a client's People) did not
-- give one. Until those screens choose a role, a new person gets the ready-made role matching what
-- they are added as: the office Administrador, a driver Chofer, a client's person Cliente.
--
-- Then the office's own functions for roles (team.manage): make or change a role (its name and
-- permissions), remove one no one holds, give a person a role, and give a client's person another
-- role at one of their locations. The business always keeps someone who may manage people and roles.
-- A role may say in a line what it is for. The ready-made roles cannot be removed, and Administrador
-- always holds every permission: renamed or described, it stays the role that may do everything.

alter table public.roles add column description text check (char_length(description) <= 200);

create function private.default_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role_id is null then
    select r.id into new.role_id from public.roles r
    where r.business_id = new.business_id
      and r.ready = case new.role when 'admin' then 'admin' when 'driver' then 'driver' else 'customer' end;
  end if;
  return new;
end;
$$;
revoke execute on function private.default_role() from public, anon, authenticated;
create trigger memberships_default_role before insert on public.memberships
for each row execute function private.default_role();

-- Someone still may manage people and roles, other than through Stellara.
create function private.keeps_a_manager(p_business uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.memberships m join public.roles r on r.id = m.role_id
    where m.business_id = p_business and m.removed_at is null and 'team.manage' = any (r.permissions)
  ) then raise exception 'last_manager' using errcode = 'P0001'; end if;
end;
$$;

-- Makes a role, or changes its name, line and permissions, all at once. A ready-made role keeps its
-- key; renamed, it shows its new name. Administrador keeps every permission. Gives its id.
create function public.save_role(p_user uuid, p_via text, p_business uuid, p_role uuid, p_name text, p_description text, p_permissions text[])
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'team.manage');
  saved uuid;
  kept text[] := array(select distinct p from unnest(p_permissions) as p order by p);
  line text := nullif(trim(coalesce(p_description, '')), '');
begin
  if not private.permissions_ok(kept) then raise exception 'invalid' using errcode = 'P0001'; end if;
  if p_role is null then
    if nullif(trim(coalesce(p_name, '')), '') is null then raise exception 'invalid' using errcode = 'P0001'; end if;
    insert into public.roles (business_id, name, description, permissions) values (p_business, trim(p_name), line, kept) returning id into saved;
  else
    update public.roles r set
      name = coalesce(nullif(trim(coalesce(p_name, '')), ''), r.name),
      description = line,
      -- Administrador may do everything, whatever was sent.
      permissions = case when r.ready = 'admin' then r.permissions else kept end
    where r.id = p_role and r.business_id = p_business returning r.id into saved;
    if saved is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  perform private.keeps_a_manager(p_business);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_role', 'role', saved, jsonb_build_object('name', trim(coalesce(p_name, '')), 'description', line, 'permissions', to_jsonb(kept)));
  return saved;
end;
$$;

-- Removes a role the business made, once no one holds it, at their own or at a location.
create function public.remove_role(p_user uuid, p_via text, p_business uuid, p_role uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'team.manage');
begin
  if exists (select 1 from public.memberships m where m.role_id = p_role and m.removed_at is null)
    or exists (select 1 from public.membership_locations ml where ml.role_id = p_role)
  then raise exception 'in_use' using errcode = 'P0001'; end if;
  -- Removed people keep their name on what they did; their role goes back to the ready-made one.
  update public.memberships m set role_id = (
    select r.id from public.roles r where r.business_id = p_business
      and r.ready = case m.role when 'admin' then 'admin' when 'driver' then 'driver' else 'customer' end)
  where m.role_id = p_role;
  delete from public.roles r where r.id = p_role and r.business_id = p_business and r.ready is null;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id)
  values (p_business, who, p_via, 'remove_role', 'role', p_role);
end;
$$;

-- Gives a person a role: the office's people by whoever manages people, a client's people by whoever
-- manages clients.
create function public.set_member_role(p_user uuid, p_via text, p_business uuid, p_member uuid, p_role uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  seen public.memberships;
  who uuid;
begin
  select * into seen from public.memberships m where m.id = p_member and m.business_id = p_business and m.removed_at is null for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  who := private.require(p_user, p_business, case when seen.client_id is null then 'team.manage' else 'clients.manage' end);
  if not exists (select 1 from public.roles r where r.id = p_role and r.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  update public.memberships m set role_id = p_role where m.id = p_member;
  perform private.keeps_a_manager(p_business);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'set_member_role', 'membership', p_member, jsonb_build_object('role', p_role));
end;
$$;

-- Gives a client's person another role at one of their listed locations; no role puts their own back.
create function public.set_location_role(p_user uuid, p_via text, p_business uuid, p_member uuid, p_location uuid, p_role uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
begin
  if p_role is not null and not exists (select 1 from public.roles r where r.id = p_role and r.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  update public.membership_locations ml set role_id = p_role
  where ml.membership_id = p_member and ml.location_id = p_location and ml.business_id = p_business;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'set_location_role', 'membership', p_member, jsonb_build_object('location', p_location, 'role', p_role));
end;
$$;

revoke execute on function
  private.keeps_a_manager(uuid),
  public.save_role(uuid, text, uuid, uuid, text, text, text[]),
  public.remove_role(uuid, text, uuid, uuid),
  public.set_member_role(uuid, text, uuid, uuid, uuid),
  public.set_location_role(uuid, text, uuid, uuid, uuid, uuid)
from public, anon, authenticated;
grant execute on function
  private.keeps_a_manager(uuid),
  public.save_role(uuid, text, uuid, uuid, text, text, text[]),
  public.remove_role(uuid, text, uuid, uuid),
  public.set_member_role(uuid, text, uuid, uuid, uuid),
  public.set_location_role(uuid, text, uuid, uuid, uuid, uuid)
to service_role;
