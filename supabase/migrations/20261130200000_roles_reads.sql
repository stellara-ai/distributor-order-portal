-- Roles and permissions, step A3: what each person may read follows their permissions. Every read
-- rule on the business's data asks one of three functions; each now answers from the person's role
-- instead of a fixed role name, so the rules themselves do not change:
--
--   my_businesses(...)  'admin' means the office: a role that opens the office or manages any part
--                       of the business; 'driver' means a role that opens the driver's screens;
--                       'client' means one of a client's people. Asked with all three, any member.
--   my_locations()      a client's person's locations where their role there opens ordering: all
--                       of their client's, or those listed, each with the role held there.
--   my_clients()        a client's person's client, when their role opens ordering.
--
-- What each person may read does not change: their roles hold what they had. A role made later
-- with, say, only "edit orders" reads what the office reads; one without ordering reads no
-- client's data.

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
        'office.open', 'orders.edit', 'prices.set',
        'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage'])
      or ('driver' = any (roles) and r.permissions && array['drive.open', 'loading.mark', 'deliveries.record'])
      or ('client' = any (roles) and m.client_id is not null)
    )
$$;

create or replace function private.my_locations()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select l.id
  from public.memberships m
  join public.locations l on l.client_id = m.client_id and l.business_id = m.business_id
  left join public.membership_locations ml on ml.membership_id = m.id and ml.location_id = l.id
  join public.roles r on r.id = coalesce(ml.role_id, m.role_id)
  where m.user_id = (select auth.uid()) and m.removed_at is null and m.client_id is not null
    and (m.all_locations or ml.location_id is not null)
    and 'order.open' = any (r.permissions)
$$;

create or replace function private.my_clients()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.client_id from public.memberships m join public.roles r on r.id = m.role_id
  where m.user_id = (select auth.uid()) and m.removed_at is null and m.client_id is not null
    and 'order.open' = any (r.permissions)
$$;
