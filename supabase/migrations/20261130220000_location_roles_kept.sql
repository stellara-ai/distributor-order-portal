-- Roles and permissions, step A4: a client's person keeps the role they hold at a location.
--
-- Saving a person's locations removed every row and wrote the list again, so a role held at one of
-- them (A1) was lost on each save. Now the locations kept keep their row and its role; only those
-- taken off go, and new ones are added.
--
-- And someone who orders for all of their client's locations may also hold another role at one of
-- them: a row then names that location only for its role. Every rule already reads "all of their
-- client's locations, or one listed", so such a row gives no location they did not have.

create or replace function private.set_member_locations(p_member uuid, p_client uuid, p_business uuid, p_all boolean, p_locations uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not p_all and cardinality(p_locations) = 0 then raise exception 'invalid' using errcode = 'P0001'; end if;
  update public.memberships m set all_locations = p_all where m.id = p_member;
  if p_all then
    -- All of them: a row stays only for another role held there.
    delete from public.membership_locations ml where ml.membership_id = p_member and ml.role_id is null;
  else
    delete from public.membership_locations ml where ml.membership_id = p_member and not (ml.location_id = any (p_locations));
    insert into public.membership_locations (membership_id, location_id, client_id, business_id)
    select distinct p_member, l.id, p_client, p_business from public.locations l
    where l.id = any (p_locations) and l.client_id = p_client and l.business_id = p_business
    on conflict (membership_id, location_id) do nothing;
  end if;
end;
$$;

-- Gives a client's person another role at one of the locations they order for; no role puts their
-- own back there.
create or replace function public.set_location_role(p_user uuid, p_via text, p_business uuid, p_member uuid, p_location uuid, p_role uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
  seen public.memberships;
begin
  select * into seen from public.memberships m
  where m.id = p_member and m.business_id = p_business and m.client_id is not null and m.removed_at is null for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if p_role is not null and not exists (select 1 from public.roles r where r.id = p_role and r.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if seen.all_locations then
    -- Ordering for all of them: the row exists only while it holds another role.
    if p_role is null then
      delete from public.membership_locations ml where ml.membership_id = p_member and ml.location_id = p_location;
    else
      insert into public.membership_locations (membership_id, location_id, client_id, business_id, role_id)
      select p_member, l.id, seen.client_id, p_business, p_role from public.locations l
      where l.id = p_location and l.client_id = seen.client_id and l.business_id = p_business
      on conflict (membership_id, location_id) do update set role_id = excluded.role_id;
      if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    end if;
  else
    update public.membership_locations ml set role_id = p_role
    where ml.membership_id = p_member and ml.location_id = p_location and ml.business_id = p_business;
    if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'set_location_role', 'membership', p_member, jsonb_build_object('location', p_location, 'role', p_role));
end;
$$;
