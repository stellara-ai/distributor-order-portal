-- Saved views (owner, 2026-12-03): a search of the office's orders kept under a name, shown as a
-- pill after the four built-in views (Ready, Review, Invoiced, All), which stay fixed in the code
-- and are never rows here. Each view is its maker's; shared, everyone in the office sees it too,
-- and only its maker changes or removes it. Written only through the server's use cases.

create table public.saved_views (
  -- Made on the device, so saving again (a retry) keeps one view.
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  -- The search as the page's address holds it ({"q": "...", "status": "confirmed", ...}).
  search jsonb not null check (jsonb_typeof(search) = 'object' and pg_column_size(search) <= 4000),
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One name once per person, whatever its case.
create unique index saved_views_name on public.saved_views (business_id, user_id, lower(btrim(name)));
create index saved_views_shared on public.saved_views (business_id) where shared;

alter table public.saved_views enable row level security;

create policy "The office reads its own views and the shared ones" on public.saved_views for select to authenticated
  using (
    (user_id = (select auth.uid()) or shared)
    and (select private.can((select auth.uid()), business_id, 'office.open'))
  );

-- Saves a view, new or changed: only its maker changes it, and a person keeps at most 30.
create function public.save_view(p_user uuid, p_business uuid, p_id uuid, p_name text, p_search jsonb, p_shared boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_owner uuid;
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
  insert into public.saved_views (id, business_id, user_id, name, search, shared)
  values (p_id, p_business, p_user, btrim(p_name), p_search, p_shared)
  on conflict (id) do update
    set name = excluded.name, search = excluded.search, shared = excluded.shared, updated_at = now()
    where public.saved_views.user_id = p_user and public.saved_views.business_id = p_business;
end;
$$;

-- Removes a view of the person's own; removing one already gone is not an error.
create function public.remove_view(p_user uuid, p_business uuid, p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not private.can(p_user, p_business, 'office.open') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  delete from public.saved_views where id = p_id and business_id = p_business and user_id = p_user;
end;
$$;

revoke execute on function public.save_view(uuid, uuid, uuid, text, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.remove_view(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_view(uuid, uuid, uuid, text, jsonb, boolean) to service_role;
grant execute on function public.remove_view(uuid, uuid, uuid) to service_role;
