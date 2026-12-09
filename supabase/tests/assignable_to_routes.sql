-- Assignable to routes, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/assignable_to_routes.sql
begin;

insert into auth.users (id, email) select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 2) n;
insert into public.businesses (id, name) values ('00000000-0000-4000-b000-00000000000a', 'A');
-- 1 Administrador, 2 the ready-made delivery person.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@x.x'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), null, false, 'Driver', '2@x.x');

create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.refusal(statement text) returns text language plpgsql as $$
begin execute statement; return 'done'; exception when others then return sqlerrm; end $$;

do $$
declare
  office uuid := '00000000-0000-4000-a000-000000000001';
  business uuid := '00000000-0000-4000-b000-00000000000a';
  driver_role uuid := (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver');
  billing_role uuid := (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'billing');
  route uuid;
  made uuid;
begin
  perform pg_temp.expect('the ready-made delivery person may drive', exists (select 1 from public.roles where id = driver_role and 'routes.assignable' = any (permissions)), true);
  perform pg_temp.expect('Administrador drives no route', exists (select 1 from public.roles r where r.business_id = business and r.ready = 'admin' and 'routes.assignable' = any (r.permissions)), false);

  perform pg_temp.expect('Administrador is not put on a route',
    pg_temp.refusal(format('select public.save_route(%L, %L, %L, null, %L, %L)', office, 'test', business, 'North', '00000000-0000-4000-e000-000000000001')), 'invalid');
  route := public.save_route(office, 'test', business, null, 'North', '00000000-0000-4000-e000-000000000002');
  perform pg_temp.expect('the delivery person is', (select driver_id from public.routes where id = route), '00000000-0000-4000-e000-000000000002'::uuid);

  perform pg_temp.expect('the driver''s role keeps the permission while they drive',
    pg_temp.refusal(format('select public.save_role(%L, %L, %L, %L, null, null, %L)', office, 'test', business, driver_role, array['drive.open', 'loading.mark'])), 'drives_route');
  perform pg_temp.expect('the driver keeps a role that may drive',
    pg_temp.refusal(format('select public.set_member_role(%L, %L, %L, %L, %L)', office, 'test', business, '00000000-0000-4000-e000-000000000002', billing_role)), 'drives_route');

  -- As the server calls them, so every check they ask is one it may run.
  set local role service_role;
  made := public.save_role(office, 'test', business, null, 'Helper', null, array['routes.assignable']);
  perform public.set_member_role(office, 'test', business, '00000000-0000-4000-e000-000000000001', (select r.id from public.roles r where r.business_id = business and r.ready = 'admin'));
  reset role;
  perform pg_temp.expect('assignable to routes brings the delivery screens', (select permissions from public.roles where id = made), array['drive.open', 'routes.assignable']);

  -- Once the route has no driver, the role may lose it.
  perform public.save_route(office, 'test', business, route, 'North', null);
  perform pg_temp.expect('a role no one drives with may lose it',
    pg_temp.refusal(format('select public.save_role(%L, %L, %L, %L, null, null, %L)', office, 'test', business, driver_role, array['drive.open', 'loading.mark'])), 'done');
end $$;

select 'assignable_to_routes: all passed' as result;
rollback;
