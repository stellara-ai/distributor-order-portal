-- Who sees what, proven on invented people and undone at the end. Any failure raises and stops.
--   npx supabase db query --remote -f supabase/tests/foundation.sql
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000001', 'office-a@test.invalid'),
  ('00000000-0000-4000-a000-000000000002', 'driver-a@test.invalid'),
  ('00000000-0000-4000-a000-000000000003', 'one-location@test.invalid'),
  ('00000000-0000-4000-a000-000000000004', 'all-locations@test.invalid'),
  ('00000000-0000-4000-a000-000000000005', 'office-b@test.invalid'),
  ('00000000-0000-4000-a000-000000000006', 'removed@test.invalid'),
  ('00000000-0000-4000-a000-000000000007', 'nobody@test.invalid'),
  ('00000000-0000-4000-a000-000000000008', 'no-locations@test.invalid');

insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'),
  ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.business_settings (business_id)
  select id from public.businesses where id::text like '00000000-0000-4000-b000-%';
insert into public.business_domains (host, business_id) values
  ('a.test.invalid', '00000000-0000-4000-b000-00000000000a'),
  ('b.test.invalid', '00000000-0000-4000-b000-00000000000b');

insert into public.clients (id, business_id, name) values
  ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Client A1'),
  ('00000000-0000-4000-c000-0000000000a2', '00000000-0000-4000-b000-00000000000a', 'Client A2'),
  ('00000000-0000-4000-c000-0000000000b1', '00000000-0000-4000-b000-00000000000b', 'Client B1');
insert into public.client_settings (client_id, business_id)
  select id, business_id from public.clients where id::text like '00000000-0000-4000-c000-%';
insert into public.locations (id, business_id, client_id, name) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'A1 kitchen'),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'A1 cafeteria'),
  ('00000000-0000-4000-d000-0000000000a3', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a2', 'A2 kitchen'),
  ('00000000-0000-4000-d000-0000000000b1', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-c000-0000000000b1', 'B1 kitchen');
insert into public.location_contacts (business_id, location_id, name, role)
  select business_id, id, 'A contact', 'receives' from public.locations where id::text like '00000000-0000-4000-d000-%';

insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email, removed_at) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office A', 'office-a@test.invalid', null),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), null, false, 'Driver A', 'driver-a@test.invalid', null),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'One location', 'one-location@test.invalid', null),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'All locations', 'all-locations@test.invalid', null),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', 'office-b@test.invalid', null),
  ('00000000-0000-4000-e000-000000000006', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000006', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Removed', 'removed@test.invalid', now()),
  ('00000000-0000-4000-e000-000000000008', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000008', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'No locations', 'no-locations@test.invalid', null);
insert into public.membership_locations (membership_id, location_id, client_id, business_id) values
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');
insert into public.audit_log (business_id, via, action, entity)
  select id, 'test', 'add_member', 'membership' from public.businesses where id::text like '00000000-0000-4000-b000-%';

-- How many rows of each table a user reads.
create function pg_temp.seen(person text) returns jsonb language plpgsql as $$
declare
  t text; n int; result jsonb := '{}';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  foreach t in array array['businesses','business_settings','business_domains','clients','client_settings','locations','location_contacts','memberships','membership_locations','audit_log'] loop
    execute format('select count(*) from public.%I', t) into n;
    result := result || jsonb_build_object(t, n);
  end loop;
  reset role;
  return result;
end $$;

create function pg_temp.expect(what text, got jsonb, wanted jsonb) returns void language plpgsql as $$
begin
  if got is distinct from wanted then raise exception 'FAILED %: read %, wanted %', what, got, wanted; end if;
end $$;

select pg_temp.expect('office A reads all of A and nothing of B', pg_temp.seen('1'), '{"businesses":1,"business_settings":1,"business_domains":1,"clients":2,"client_settings":2,"locations":3,"location_contacts":3,"memberships":6,"membership_locations":1,"audit_log":1}');
select pg_temp.expect('driver A reads no settings', pg_temp.seen('2'), '{"businesses":1,"business_settings":0,"business_domains":0,"clients":2,"client_settings":0,"locations":3,"location_contacts":3,"memberships":1,"membership_locations":0,"audit_log":0}');
select pg_temp.expect('a chef with one location reads only it', pg_temp.seen('3'), '{"businesses":1,"business_settings":0,"business_domains":0,"clients":1,"client_settings":0,"locations":1,"location_contacts":0,"memberships":1,"membership_locations":1,"audit_log":0}');
select pg_temp.expect('a chef with all locations reads their client''s', pg_temp.seen('4'), '{"businesses":1,"business_settings":0,"business_domains":0,"clients":1,"client_settings":0,"locations":2,"location_contacts":0,"memberships":1,"membership_locations":0,"audit_log":0}');
select pg_temp.expect('office B reads only B', pg_temp.seen('5'), '{"businesses":1,"business_settings":1,"business_domains":1,"clients":1,"client_settings":1,"locations":1,"location_contacts":1,"memberships":1,"membership_locations":0,"audit_log":1}');
select pg_temp.expect('a removed person reads nothing', pg_temp.seen('6'), '{"businesses":0,"business_settings":0,"business_domains":0,"clients":0,"client_settings":0,"locations":0,"location_contacts":0,"memberships":0,"membership_locations":0,"audit_log":0}');
select pg_temp.expect('a stranger reads nothing', pg_temp.seen('7'), '{"businesses":0,"business_settings":0,"business_domains":0,"clients":0,"client_settings":0,"locations":0,"location_contacts":0,"memberships":0,"membership_locations":0,"audit_log":0}');
select pg_temp.expect('a chef given no location reads none', pg_temp.seen('8')->'locations', '0');

-- Nothing can be written from the app, by anyone, and nothing read signed out.
create function pg_temp.refused(what text, as_role text, statement text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}', true);
  execute format('set local role %I', as_role);
  begin
    execute statement;
  exception when insufficient_privilege or foreign_key_violation or check_violation or unique_violation then
    reset role;
    return;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    perform pg_temp.refused('insert into ' || t, 'authenticated', format('insert into public.%I default values', t));
    perform pg_temp.refused('delete from ' || t, 'authenticated', format('delete from public.%I', t));
    perform pg_temp.refused('truncate ' || t, 'authenticated', format('truncate public.%I', t));
    perform pg_temp.refused('signed out read of ' || t, 'anon', format('select 1 from public.%I', t));
    if not (select relrowsecurity from pg_class where oid = format('public.%I', t)::regclass) then raise exception 'FAILED: % has no row-level security', t; end if;
    if t <> 'platform_owners' and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and (column_name = 'business_id' or t = 'businesses')) then
      raise exception 'FAILED: % has no business_id', t;
    end if;
  end loop;
end $$;
select pg_temp.refused('update a business', 'authenticated', 'update public.businesses set name = ''x''');
select pg_temp.refused('change the audit log on the server', 'service_role', 'update public.audit_log set action = ''x''');
select pg_temp.refused('empty the audit log on the server', 'service_role', 'delete from public.audit_log');
select pg_temp.refused('signed out, ask for someone''s businesses', 'anon', 'select private.my_businesses(''{admin}'')');

-- Not even the server can mix two businesses, or give a chef another client's location.
select pg_temp.refused('a location of A under a client of B', 'service_role', $q$insert into public.locations (business_id, client_id, name) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000b1', 'x')$q$);
select pg_temp.refused('a chef given another client''s location', 'service_role', $q$insert into public.membership_locations (membership_id, location_id, client_id, business_id) values ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-d000-0000000000a3', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a')$q$);
select pg_temp.refused('two places in one business', 'service_role', $q$insert into public.memberships (business_id, user_id, role_id, name, email) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), 'x', 'x@x')$q$);
select pg_temp.refused('all of a client''s locations without a client', 'service_role', $q$insert into public.memberships (business_id, user_id, all_locations, name, email) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000007', true, 'x', 'x@x')$q$);

-- A new table starts closed and protected, without anyone remembering to.
create table public.made_by_test (id int);
do $$ begin
  if not (select relrowsecurity from pg_class where oid = 'public.made_by_test'::regclass) then raise exception 'FAILED: a new table has no row-level security'; end if;
  if has_table_privilege('authenticated', 'public.made_by_test', 'select') or has_table_privilege('anon', 'public.made_by_test', 'select') then raise exception 'FAILED: a new table is open to the app'; end if;
end $$;
create function public.made_by_test_fn() returns int language sql as 'select 1';
do $$ begin
  if has_function_privilege('anon', 'public.made_by_test_fn()', 'execute') or has_function_privilege('authenticated', 'public.made_by_test_fn()', 'execute') then raise exception 'FAILED: a new function is open to the app'; end if;
end $$;

select 'foundation: all passed' as result;
rollback;
