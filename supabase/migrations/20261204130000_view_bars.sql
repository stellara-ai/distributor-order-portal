-- The office's views row is each person's own bar (owner, 2026-12-04): up to 5 views in their
-- order, then All and Views, which are not stored. A view is one of the three built in (ready,
-- needsLook, confirmed) or the id of a saved view the person sees (their own, or shared). With no
-- row, the bar is the three built in. A saved view later deleted or unshared stays in the row until
-- the bar is next saved; the screens leave out what they cannot find.
-- Saved views also keep their maker's name, so the Views menu says who shared one.

create table public.view_bars (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null,
  views text[] not null check (cardinality(views) <= 5),
  updated_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

alter table public.view_bars enable row level security;

create policy "The office reads its own bar" on public.view_bars for select to authenticated
  using (user_id = (select auth.uid()) and (select private.can((select auth.uid()), business_id, 'office.open')));

-- Saves the person's bar whole, so saving it again changes nothing.
create function public.set_view_bar(p_user uuid, p_business uuid, p_views text[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_view text;
begin
  if not private.can(p_user, p_business, 'office.open') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_views is null or cardinality(p_views) > 5 or array_position(p_views, null) is not null
    or cardinality(p_views) <> (select count(distinct v) from unnest(p_views) v) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  foreach v_view in array p_views loop
    if v_view in ('ready', 'needsLook', 'confirmed') then
      continue;
    end if;
    if v_view !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or not exists (
      select 1 from public.saved_views
      where id = v_view::uuid and business_id = p_business and (user_id = p_user or shared)
    ) then
      raise exception 'unknown_view' using errcode = 'P0001';
    end if;
  end loop;
  insert into public.view_bars (business_id, user_id, views)
  values (p_business, p_user, p_views)
  on conflict (business_id, user_id) do update set views = excluded.views, updated_at = now();
end;
$$;

revoke execute on function public.set_view_bar(uuid, uuid, text[]) from public, anon, authenticated;
grant execute on function public.set_view_bar(uuid, uuid, text[]) to service_role;

-- The maker's name as the office knows them, kept with each view as it is saved.
alter table public.saved_views add column maker_name text not null default '';
update public.saved_views s set maker_name = m.name
from public.memberships m
where m.user_id = s.user_id and m.business_id = s.business_id and m.client_id is null and m.removed_at is null;

create or replace function public.save_view(p_user uuid, p_business uuid, p_id uuid, p_name text, p_search jsonb, p_shared boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_maker text;
begin
  if not private.can(p_user, p_business, 'office.open') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select user_id into v_owner from public.saved_views where id = p_id;
  if v_owner is not null and (v_owner <> p_user) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if v_owner is null and (select count(*) from public.saved_views where business_id = p_business and user_id = p_user) >= 30 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.saved_views
    where business_id = p_business and user_id = p_user and id <> p_id and lower(btrim(name)) = lower(btrim(p_name))
  ) then
    raise exception 'in_use' using errcode = 'P0001';
  end if;
  select coalesce(m.name, '') into v_maker from public.memberships m
  where m.user_id = p_user and m.business_id = p_business and m.client_id is null and m.removed_at is null
  order by m.created_at limit 1;
  insert into public.saved_views (id, business_id, user_id, name, search, shared, maker_name)
  values (p_id, p_business, p_user, btrim(p_name), p_search, p_shared, coalesce(v_maker, ''))
  on conflict (id) do update
    set name = excluded.name, search = excluded.search, shared = excluded.shared, maker_name = excluded.maker_name, updated_at = now()
    where public.saved_views.user_id = p_user and public.saved_views.business_id = p_business;
end;
$$;
