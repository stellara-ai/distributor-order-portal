-- Assignable to routes (owner, 2026-12-08): a permission says who may drive a route, instead of
-- guessing it from the delivery screens. Only someone whose role holds it may be put on a route,
-- and only they hear what drivers hear. It brings the delivery screens with it, where their stops
-- are. A route's driver always keeps it: a change of role or of a role's permissions that would
-- take it from someone driving a route is refused (`drives_route`).
--
-- The functions changed keep their bodies; only the lines named here change, rewritten from the
-- function as it is in the database, and the migration stops if any is not where expected.

create function private.rewrite_in(p_schema text, p_name text, p_old text, p_new text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = p_schema and p.proname = p_name;
  if definition is null then raise exception 'Function %.% not found', p_schema, p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function %.% does not hold the expected text exactly once', p_schema, p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

-- The one list of permissions, the same as core/permissions.ts.
create or replace function private.permission_ok(permission text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select permission in (
    'office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'products.manage', 'payments.manage',
    'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage',
    'drive.open', 'routes.assignable', 'loading.mark', 'deliveries.record',
    'order.open', 'orders.place', 'orders.change', 'deliveries.sign'
  )
$$;

-- Only someone who may drive is put on a route.
select private.rewrite_in('private', 'route_driver_ok',
  $old$and 'drive.open' = any (r.permissions)$old$,
  $new$and 'routes.assignable' = any (r.permissions)$new$);

-- A new business's ready-made driver may drive; Administrador opens the delivery screens but drives no route.
select private.rewrite_in('private', 'seed_roles',
  $old$array['drive.open', 'loading.mark', 'deliveries.record'] ||$old$,
  $new$array['drive.open', 'routes.assignable', 'loading.mark', 'deliveries.record'] ||$new$);

-- Every route's driver, its own and each day's from today, still may drive.
create function private.keeps_route_drivers(p_business uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (
    select 1 from (
      select r.driver_id from public.routes r where r.business_id = p_business and r.driver_id is not null
      union
      select d.driver_id from public.route_day_drivers d where d.business_id = p_business and d.day >= current_date
    ) as driving
    join public.memberships m on m.id = driving.driver_id and m.removed_at is null
    join public.roles r on r.id = m.role_id
    where not 'routes.assignable' = any (r.permissions)
  ) then raise exception 'drives_route' using errcode = 'P0001'; end if;
end;
$$;

-- Assignable to routes brings the delivery screens; neither saving a role nor changing someone's
-- role may take it from a route's driver.
select private.rewrite_in('public', 'save_role',
  $old$kept text[] := array(select distinct p from unnest(p_permissions) as p order by p);$old$,
  $new$kept text[] := array(select distinct p from unnest(p_permissions || case when 'routes.assignable' = any (p_permissions) then array['drive.open'] else '{}' end) as p order by p);$new$);
select private.rewrite_in('public', 'save_role',
  $old$  perform private.keeps_a_manager(p_business);$old$,
  $new$  perform private.keeps_a_manager(p_business);
  perform private.keeps_route_drivers(p_business);$new$);
select private.rewrite_in('public', 'set_member_role',
  $old$  perform private.keeps_a_manager(p_business);$old$,
  $new$  perform private.keeps_a_manager(p_business);
  perform private.keeps_route_drivers(p_business);$new$);

-- Today's drivers stay drivers: a team role that opens the delivery screens but not the office, the
-- ready-made driver, and the role of anyone driving a route now.
update public.roles r
set permissions = array(select distinct p from unnest(r.permissions || array['routes.assignable', 'drive.open']) as p order by p)
where not 'routes.assignable' = any (r.permissions)
  and (
    r.ready = 'driver'
    or ('drive.open' = any (r.permissions) and not 'office.open' = any (r.permissions) and not 'order.open' = any (r.permissions))
    or r.id in (
      select m.role_id from public.memberships m
      where m.id in (select driver_id from public.routes where driver_id is not null union select driver_id from public.route_day_drivers)
    )
  );

do $$
declare
  business uuid;
begin
  for business in select id from public.businesses loop
    perform private.keeps_route_drivers(business);
  end loop;
end;
$$;

drop function private.rewrite_in(text, text, text, text);
