-- Roles and permissions: "Products" (decided 2026-11-30), a permission of its own for keeping the
-- catalog (adding and changing products, their photos, retiring one), apart from "Set prices", so
-- someone who keeps the catalog need not see what each client pays. Administrador holds it, as
-- every business's Administrador holds every office and business permission; Stellara's own staff
-- may use it setting a business up. Nothing asks it yet: the products screen will.
-- The same list is in core/permissions.ts; a test keeps them equal.

create or replace function private.permission_ok(permission text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select permission in (
    'office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'products.manage',
    'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage',
    'drive.open', 'loading.mark', 'deliveries.record',
    'order.open', 'orders.place', 'orders.change', 'deliveries.sign'
  )
$$;

-- Every Administrador now, and every business's from now on.
update public.roles r set permissions = array(select distinct p from unnest(r.permissions || array['products.manage']) as p order by p)
where r.ready = 'admin';

create or replace function private.seed_roles(p_business uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  drivers_invoice boolean := coalesce((select s.drivers_may_invoice from public.business_settings s where s.business_id = p_business), true);
begin
  insert into public.roles (business_id, ready, permissions) values
    (p_business, 'admin', array[
      'office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'products.manage',
      'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage',
      'drive.open', 'loading.mark', 'deliveries.record']),
    (p_business, 'billing', array['office.open', 'orders.edit', 'orders.invoice', 'prices.set']),
    (p_business, 'driver', array['drive.open', 'loading.mark', 'deliveries.record'] || case when drivers_invoice then array['orders.invoice'] else '{}' end),
    (p_business, 'customer', array['order.open', 'orders.place', 'orders.change', 'deliveries.sign']),
    (p_business, 'customer_view', array['order.open'])
  on conflict do nothing;
end;
$$;

-- Stellara's own staff, setting a business up, may also keep its catalog.
create or replace function private.can(p_user uuid, p_business uuid, p_permission text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m join public.roles r on r.id = m.role_id
    where m.user_id = p_user and m.business_id = p_business and m.removed_at is null and p_permission = any (r.permissions)
  ) or (
    p_permission in ('settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage', 'products.manage')
    and exists (select 1 from public.platform_owners o where o.user_id = p_user)
  )
$$;

-- Someone who keeps the catalog reads what the office reads.
create or replace function private.my_businesses(roles text[])
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.business_id from public.memberships m join public.roles r on r.id = m.role_id
  where m.user_id = (select auth.uid()) and m.removed_at is null
    and (
      roles @> array['admin', 'driver', 'client']
      -- Invoicing alone is not the office: a driver may invoice at the door.
      or ('admin' = any (roles) and r.permissions && array[
        'office.open', 'orders.edit', 'prices.set', 'products.manage',
        'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage'])
      or ('driver' = any (roles) and r.permissions && array['drive.open', 'loading.mark', 'deliveries.record'])
      or ('client' = any (roles) and m.client_id is not null)
    )
$$;
