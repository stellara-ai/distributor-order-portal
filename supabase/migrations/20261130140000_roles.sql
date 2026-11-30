-- Roles and permissions, one source (decided 2026-11-30), step A1: the list of permissions, each
-- business's roles as named sets of them, each person's role, and the one check every action, read
-- rule and screen will ask: `private.can`. Nothing changes what anyone may do yet: everyone gets the
-- role matching what they do today, and the old checks stay until each moves to `can` (A2 to A4).
-- The same list is in core/permissions.ts; a test keeps them equal.

-- The permissions there are.
create function private.permission_ok(permission text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select permission in (
    'office.open', 'orders.edit', 'orders.invoice', 'prices.set',
    'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage',
    'drive.open', 'loading.mark', 'deliveries.record',
    'order.open', 'orders.place', 'orders.change', 'deliveries.sign'
  )
$$;

create function private.permissions_ok(held text[])
returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(bool_and(private.permission_ok(p)), true) from unnest(held) as p
$$;

-- A business's roles. A ready-made one has a key and is named on screen in the reader's language
-- until the business renames it; one the business makes has a name of its own.
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  ready text check (ready in ('admin', 'billing', 'driver', 'customer', 'customer_view')),
  name text check (char_length(name) between 1 and 60),
  permissions text[] not null default '{}' check (private.permissions_ok(permissions)),
  created_at timestamptz not null default now(),
  check (ready is not null or name is not null),
  unique (id, business_id)
);
create unique index on public.roles (business_id, ready) where ready is not null;
create unique index on public.roles (business_id, lower(name)) where name is not null;

alter table public.roles enable row level security;
grant select on public.roles to authenticated;
-- Everyone in the business may read its roles (their names say what someone may do); only the
-- server writes them.
create policy "Members read the business's roles" on public.roles for select to authenticated
  using (business_id in (select private.my_businesses('{admin,driver,client}')));

-- The ready-made roles, for a business that has none yet.
create function private.seed_roles(p_business uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  drivers_invoice boolean := coalesce((select s.drivers_may_invoice from public.business_settings s where s.business_id = p_business), true);
begin
  insert into public.roles (business_id, ready, permissions) values
    (p_business, 'admin', array[
      'office.open', 'orders.edit', 'orders.invoice', 'prices.set',
      'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage',
      'drive.open', 'loading.mark', 'deliveries.record']),
    (p_business, 'billing', array['office.open', 'orders.edit', 'orders.invoice', 'prices.set']),
    (p_business, 'driver', array['drive.open', 'loading.mark', 'deliveries.record'] || case when drivers_invoice then array['orders.invoice'] else '{}' end),
    (p_business, 'customer', array['order.open', 'orders.place', 'orders.change', 'deliveries.sign']),
    (p_business, 'customer_view', array['order.open'])
  on conflict do nothing;
end;
$$;

select private.seed_roles(b.id) from public.businesses b;

-- Each person's role, filled from what they do today. The foreign key names the business, so a role
-- of another business can never be given; no new key is added on memberships, so the API never reads
-- it as a link between businesses and roles.
alter table public.memberships add column role_id uuid;
update public.memberships m set role_id = r.id
from public.roles r
where r.business_id = m.business_id
  and r.ready = case m.role when 'admin' then 'admin' when 'driver' then 'driver' else 'customer' end;
alter table public.memberships alter column role_id set not null;
alter table public.memberships add foreign key (role_id, business_id) references public.roles (id, business_id) on delete restrict;
create index on public.memberships (role_id);

-- A person may hold another role at one of their locations: placing orders for one, only seeing
-- another's. Empty means their own role there too.
alter table public.membership_locations add column role_id uuid;
alter table public.membership_locations add foreign key (role_id, business_id) references public.roles (id, business_id) on delete restrict;
create index on public.membership_locations (role_id);

-- ---------------------------------------------------------------------------
-- The one check
-- ---------------------------------------------------------------------------

-- Whether someone may do something in a business: their role holds the permission. Stellara's own
-- staff, setting a business up, may manage its settings, people, clients and routes.
create function private.can(p_user uuid, p_business uuid, p_permission text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m join public.roles r on r.id = m.role_id
    where m.user_id = p_user and m.business_id = p_business and m.removed_at is null and p_permission = any (r.permissions)
  ) or (
    p_permission in ('settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage')
    and exists (select 1 from public.platform_owners o where o.user_id = p_user)
  )
$$;

-- Whether someone may do something at one location: their role there, if they hold another one
-- there, else their own; and only at a location they may work at (all their client's, or those
-- listed). Someone of the business with no client (the office, drivers) works at every location.
create function private.can_at(p_user uuid, p_business uuid, p_location uuid, p_permission text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.locations l on l.id = p_location and l.business_id = m.business_id
    left join public.membership_locations ml on ml.membership_id = m.id and ml.location_id = p_location
    join public.roles r on r.id = coalesce(ml.role_id, m.role_id)
    where m.user_id = p_user and m.business_id = p_business and m.removed_at is null
      and (m.client_id is null or (m.client_id = l.client_id and (m.all_locations or ml.location_id is not null)))
      and p_permission = any (r.permissions)
  )
$$;

-- What the person signed in may do in a business, for the screens to show only that.
create function public.my_permissions(p_business uuid)
returns text[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct p), '{}') from public.memberships m
  join public.roles r on r.id = m.role_id, unnest(r.permissions) as p
  where m.user_id = (select auth.uid()) and m.business_id = p_business and m.removed_at is null
$$;

-- The businesses where the person signed in holds a permission, for read rules.
create function private.businesses_where(p_permission text)
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.business_id from public.memberships m join public.roles r on r.id = m.role_id
  where m.user_id = (select auth.uid()) and m.removed_at is null and p_permission = any (r.permissions)
$$;

revoke execute on function
  private.permission_ok(text), private.permissions_ok(text[]), private.seed_roles(uuid),
  private.can(uuid, uuid, text), private.can_at(uuid, uuid, uuid, text), public.my_permissions(uuid), private.businesses_where(text)
from public, anon, authenticated;
grant execute on function public.my_permissions(uuid), private.businesses_where(text), private.permissions_ok(text[]), private.permission_ok(text) to authenticated;
grant execute on function
  private.permission_ok(text), private.permissions_ok(text[]), private.seed_roles(uuid),
  private.can(uuid, uuid, text), private.can_at(uuid, uuid, uuid, text), public.my_permissions(uuid), private.businesses_where(text)
to service_role;
