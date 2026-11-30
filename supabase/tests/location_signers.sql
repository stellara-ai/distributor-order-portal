-- Who reads the names of those allowed to sign, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/location_signers.sql
begin;

insert into auth.users (id, email) select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 5) n;
insert into public.businesses (id, name) values ('00000000-0000-4000-b000-00000000000a', 'A'), ('00000000-0000-4000-b000-00000000000b', 'B');
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Client');
insert into public.locations (id, business_id, client_id, name) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen'),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Cafeteria');
-- 1 office, 2 chef of the kitchen, 3 office of B, 4 chef removed, 5 nobody.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email, removed_at) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@x.x', null),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'Chef', '2@x.x', null),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '3@x.x', null),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Gone', '4@x.x', now());
insert into public.membership_locations values ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');
insert into public.location_contacts (business_id, location_id, name, role, phone, approved_signer, active) values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', 'Rosa', 'receives', '+13055550100', true, true),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', 'Not allowed', 'orders', null, false, true),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', 'Left', 'receives', null, true, false),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a2', 'Other kitchen', 'receives', null, true, true);

create function pg_temp.names(person int, place text) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select coalesce(string_agg(s.name, ','), '') into result from public.location_signers(('00000000-0000-4000-d000-0000000000' || place)::uuid) s;
  reset role;
  return result;
end $$;
create function pg_temp.expect(what text, got text, wanted text) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;

select pg_temp.expect('the office', pg_temp.names(1, 'a1'), 'Chef,Rosa');
select pg_temp.expect('a chef of it', pg_temp.names(2, 'a1'), 'Chef,Rosa');
select pg_temp.expect('a chef of another location', pg_temp.names(2, 'a2'), '');
select pg_temp.expect('a location no user has', pg_temp.names(1, 'a2'), 'Other kitchen');
select pg_temp.expect('another business', pg_temp.names(3, 'a1'), '');
select pg_temp.expect('a chef whose access was removed', pg_temp.names(4, 'a1'), '');
select pg_temp.expect('a stranger', pg_temp.names(5, 'a1'), '');
insert into public.location_contacts (business_id, location_id, name, role, approved_signer) values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', ' chef', 'receives', true);
select pg_temp.expect('a contact with a user''s name', pg_temp.names(1, 'a1'), 'Chef,Rosa');
do $$ begin
  if has_function_privilege('anon', 'public.location_signers(uuid)', 'execute') then raise exception 'FAILED: signed out may call it'; end if;
end $$;

select 'location_signers: all passed' as result;
rollback;
