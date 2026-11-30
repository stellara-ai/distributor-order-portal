-- The office's clients (task 1.11): a client (a hotel group, a hospital) with its billing address
-- and document language; its locations, each with an address, the phone and email the office
-- calls, and the emails that also hear of its orders; and its people, who sign in to order for
-- all of its locations or the ones listed. Only the office changes them, through these functions,
-- each kept in the audit log. No new tables: the ones from the start hold all of it.

-- Makes a client, or changes its name, billing address, document language (null: the business's)
-- or whether it is active. Gives its id.
create function public.save_client(p_user uuid, p_via text, p_business uuid, p_client uuid, p_name text, p_billing text[], p_language text, p_active boolean)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  saved uuid;
begin
  if cardinality(p_billing) > 3 or (p_language is not null and p_language not in ('en', 'es')) then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if p_client is null then
    insert into public.clients (business_id, name, billing_address, document_language, active)
    values (p_business, trim(p_name), p_billing, p_language, p_active) returning id into saved;
  else
    update public.clients c set name = trim(p_name), billing_address = p_billing, document_language = p_language, active = p_active
    where c.id = p_client and c.business_id = p_business returning c.id into saved;
    if saved is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_client', 'client', saved, jsonb_build_object('name', trim(p_name), 'active', p_active));
  return saved;
end;
$$;

-- Makes a location of a client, or changes it: its name, address, whether it is active, the phone
-- and email the office calls (its ordering contact), and the emails that also hear of its orders.
-- Gives its id.
create function public.save_location(
  p_user uuid, p_via text, p_business uuid, p_client uuid, p_location uuid,
  p_name text, p_address text[], p_active boolean, p_phone text, p_email text, p_notify text[]
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  saved uuid;
begin
  if cardinality(p_address) > 3 or cardinality(p_notify) > 10 then raise exception 'invalid' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.clients c where c.id = p_client and c.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_location is null then
    insert into public.locations (business_id, client_id, name, address, active)
    values (p_business, p_client, trim(p_name), p_address, p_active) returning id into saved;
  else
    update public.locations l set name = trim(p_name), address = p_address, active = p_active
    where l.id = p_location and l.business_id = p_business and l.client_id = p_client returning l.id into saved;
    if saved is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;

  -- The ordering contact: the one the office's Call and Email reach.
  update public.location_contacts lc set active = false where lc.location_id = saved and lc.role = 'orders' and lc.active;
  if nullif(trim(coalesce(p_phone, '')), '') is not null or nullif(trim(coalesce(p_email, '')), '') is not null then
    insert into public.location_contacts (business_id, location_id, name, role, phone, email)
    values (p_business, saved, trim(p_name), 'orders', nullif(trim(coalesce(p_phone, '')), ''), nullif(lower(trim(coalesce(p_email, ''))), ''));
  end if;

  -- The emails that also hear of its orders, in the client's language.
  delete from public.location_notification_addresses a where a.location_id = saved and a.channel = 'email';
  insert into public.location_notification_addresses (business_id, location_id, channel, address, language)
  select distinct p_business, saved, 'email', lower(trim(e)),
    coalesce((select c.document_language from public.clients c where c.id = p_client), (select b.default_document_language from public.businesses b where b.id = p_business), 'en')
  from unnest(p_notify) as e where char_length(trim(e)) >= 3;

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_location', 'location', saved, jsonb_build_object('name', trim(p_name), 'client', p_client, 'active', p_active));
  return saved;
end;
$$;

-- Adds someone already given a sign-in by the server as one of a client's people: all of its
-- locations, or those listed. Once: someone already one of its people is given back.
create function public.add_client_member(
  p_user uuid, p_via text, p_business uuid, p_client uuid, p_member_user uuid,
  p_name text, p_email text, p_phone text, p_language text, p_all boolean, p_locations uuid[]
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  made uuid;
begin
  if p_language not in ('en', 'es') then raise exception 'invalid' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.clients c where c.id = p_client and c.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select m.id into made from public.memberships m
  where m.business_id = p_business and m.user_id = p_member_user and m.role = 'client' and m.client_id = p_client and m.removed_at is null;
  if made is null then
    insert into public.memberships (business_id, user_id, role, client_id, all_locations, name, email, phone, language)
    values (p_business, p_member_user, 'client', p_client, p_all, trim(p_name), lower(p_email), nullif(trim(coalesce(p_phone, '')), ''), p_language)
    returning id into made;
  end if;
  perform private.set_member_locations(made, p_client, p_business, p_all, p_locations);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'add_client_member', 'membership', made, jsonb_build_object('client', p_client, 'name', trim(p_name), 'all', p_all));
  return made;
end;
$$;

-- Changes one of a client's people: name, phone, their locations, or takes them out.
create function public.change_client_member(
  p_user uuid, p_via text, p_business uuid, p_member uuid, p_name text, p_phone text, p_all boolean, p_locations uuid[], p_remove boolean
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  seen public.memberships;
begin
  select * into seen from public.memberships m
  where m.id = p_member and m.business_id = p_business and m.role = 'client' and m.removed_at is null for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.memberships m set
    name = trim(p_name), phone = nullif(trim(coalesce(p_phone, '')), ''),
    removed_at = case when p_remove then now() else null end
  where m.id = p_member;
  if not p_remove then perform private.set_member_locations(p_member, seen.client_id, p_business, p_all, p_locations); end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, case when p_remove then 'remove_member' else 'change_client_member' end, 'membership', p_member,
    jsonb_build_object('client', seen.client_id, 'name', trim(p_name), 'all', p_all));
end;
$$;

-- A client's person's locations: all of the client's, or the listed ones of that client only.
create function private.set_member_locations(p_member uuid, p_client uuid, p_business uuid, p_all boolean, p_locations uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not p_all and cardinality(p_locations) = 0 then raise exception 'invalid' using errcode = 'P0001'; end if;
  update public.memberships m set all_locations = p_all where m.id = p_member;
  delete from public.membership_locations ml where ml.membership_id = p_member;
  if not p_all then
    insert into public.membership_locations (membership_id, location_id, client_id, business_id)
    select distinct p_member, l.id, p_client, p_business from public.locations l
    where l.id = any (p_locations) and l.client_id = p_client and l.business_id = p_business;
  end if;
end;
$$;

revoke execute on function
  public.save_client(uuid, text, uuid, uuid, text, text[], text, boolean),
  public.save_location(uuid, text, uuid, uuid, uuid, text, text[], boolean, text, text, text[]),
  public.add_client_member(uuid, text, uuid, uuid, uuid, text, text, text, text, boolean, uuid[]),
  public.change_client_member(uuid, text, uuid, uuid, text, text, boolean, uuid[], boolean),
  private.set_member_locations(uuid, uuid, uuid, boolean, uuid[])
from public, anon, authenticated;
grant execute on function
  public.save_client(uuid, text, uuid, uuid, text, text[], text, boolean),
  public.save_location(uuid, text, uuid, uuid, uuid, text, text[], boolean, text, text, text[]),
  public.add_client_member(uuid, text, uuid, uuid, uuid, text, text, text, text, boolean, uuid[]),
  public.change_client_member(uuid, text, uuid, uuid, text, text, boolean, uuid[], boolean),
  private.set_member_locations(uuid, uuid, uuid, boolean, uuid[])
to service_role;
