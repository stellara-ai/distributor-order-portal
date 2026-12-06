-- Team roles and customer roles (owner, 2026-12-06). A role is for the business's own team (office,
-- delivery) or for a client's people (ordering), never both: a client's person must never hold the
-- office's powers, and the team never a client's. A customer role always opens ordering. Held here,
-- and in `@core/permissions` (`isWholeRole`), as one rule:
--   * a role holds no ordering permission (team), or holds order.open and only ordering ones (customer);
--   * a client's person holds only customer roles, at their own and at each location; anyone else only team roles.
-- One check on roles and one guard on each place a role is held cover every way in: making or
-- changing a role, inviting someone, changing a person, a location's own role.

create function private.ordering_permissions() returns text[] language sql immutable set search_path = '' as $$
  select array['order.open', 'orders.place', 'orders.change', 'deliveries.sign']
$$;

-- Whether a role is wholly one kind.
create function private.role_whole(held text[]) returns boolean language sql immutable set search_path = '' as $$
  select not (held && private.ordering_permissions())
      or ('order.open' = any (held) and held <@ private.ordering_permissions())
$$;

-- Whether a role with these permissions fits someone: a client's person, or one of the team.
create function private.role_fits(held text[], for_client boolean) returns boolean language sql immutable set search_path = '' as $$
  select case when for_client then 'order.open' = any (held) and held <@ private.ordering_permissions()
              else not (held && private.ordering_permissions()) end
$$;

-- The one role that mixes today (Super Admin, held by no one) becomes a team role: its ordering
-- permissions go. A mixed role held by a client's person would keep only its ordering ones instead.
update public.roles r set permissions = array(
    select p from unnest(r.permissions) as p
    where (p = any (private.ordering_permissions())) = exists (
      select 1 from public.memberships m where m.role_id = r.id and m.client_id is not null and m.removed_at is null))
where not private.role_whole(r.permissions);

alter table public.roles add constraint roles_one_kind check (private.role_whole(permissions));

do $$
begin
  if exists (
    select 1 from public.memberships m join public.roles r on r.id = m.role_id
    where m.removed_at is null and not private.role_fits(r.permissions, m.client_id is not null)
  ) or exists (
    select 1 from public.membership_locations ml join public.roles r on r.id = ml.role_id
    where not private.role_fits(r.permissions, true)
  ) then
    raise exception 'A role is held on the wrong side; settle it by hand first';
  end if;
end;
$$;

-- A person's own role must fit them.
create function private.member_role_fits() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role_id is not null and new.removed_at is null and not exists (
    select 1 from public.roles r where r.id = new.role_id and private.role_fits(r.permissions, new.client_id is not null)
  ) then
    raise exception 'role_kind' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger member_role_fits before insert or update of role_id, client_id, removed_at on public.memberships
  for each row execute function private.member_role_fits();

-- A role at one location is a client's person's, so it must be a customer role.
create function private.location_role_fits() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role_id is not null and not exists (
    select 1 from public.roles r where r.id = new.role_id and private.role_fits(r.permissions, true)
  ) then
    raise exception 'role_kind' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger location_role_fits before insert or update of role_id on public.membership_locations
  for each row execute function private.location_role_fits();

-- A role changed must stay one kind, and still fit everyone who holds it.
create function private.role_still_fits() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.role_whole(new.permissions) or exists (
    select 1 from public.memberships m
    where m.role_id = new.id and m.removed_at is null and not private.role_fits(new.permissions, m.client_id is not null)
  ) or exists (
    select 1 from public.membership_locations ml where ml.role_id = new.id and not private.role_fits(new.permissions, true)
  ) then
    raise exception 'role_kind' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger role_still_fits before insert or update of permissions on public.roles
  for each row execute function private.role_still_fits();

revoke all on function private.member_role_fits(), private.location_role_fits(), private.role_still_fits() from public, anon, authenticated;
