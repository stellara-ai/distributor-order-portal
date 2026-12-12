-- What favorites and reminders allow and refuse, and who reads them; invented data, undone at the end.
--   npx supabase db query --remote --yes -f supabase/tests/favorites.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 6) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.business_settings (business_id) values ('00000000-0000-4000-b000-00000000000a'), ('00000000-0000-4000-b000-00000000000b');
insert into public.price_lists (id, business_id, name) values
  ('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'List'),
  ('00000000-0000-4000-9000-0000000000b1', '00000000-0000-4000-b000-00000000000b', 'List');
insert into public.clients (id, business_id, name, price_list_id) values
  ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1', '00000000-0000-4000-9000-0000000000a1'),
  ('00000000-0000-4000-c000-0000000000a2', '00000000-0000-4000-b000-00000000000a', 'A2', '00000000-0000-4000-9000-0000000000a1');
insert into public.locations (id, business_id, client_id, name, price_list_id) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'A1 kitchen', null),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'A1 cafeteria', null),
  ('00000000-0000-4000-d000-0000000000a3', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a2', 'A2 kitchen', null);
-- 1 office A, 2 chef of the A1 kitchen only, 3 head chef of all of A1, 4 chef of A2, 5 who may only look at A1.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@test.invalid'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'Chef', '2@test.invalid'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Head chef', '3@test.invalid'),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a2', true, 'Other chef', '4@test.invalid'),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer_view'), '00000000-0000-4000-c000-0000000000a1', true, 'Looker', '5@test.invalid');
insert into public.membership_locations values
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');

create function pg_temp.run(person text, statement text) returns text language plpgsql as $$
declare result text; who text := '''00000000-0000-4000-a000-00000000000' || person || '''';
begin
  set local role service_role;
  execute replace(statement, '$who', who) into result;
  reset role;
  return result;
end $$;
create function pg_temp.refused(what text, wanted text, person text, statement text) returns void language plpgsql as $$
begin
  begin
    perform pg_temp.run(person, statement);
  exception when raise_exception then
    reset role;
    if sqlerrm <> wanted then raise exception 'FAILED %: refused with %, wanted %', what, sqlerrm, wanted; end if;
    return;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;
create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
-- Reads as a signed-in person, through row-level security.
create function pg_temp.as_person(person text, statement text) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  execute statement into result;
  reset role;
  return result;
end $$;
create function pg_temp.save(id text, location text, name text) returns text language sql as $$
  select format('select public.save_favorite($who, %L, %L, %L, ''[{"product_id":"00000000-0000-4000-8000-000000000001","quantity":2000}]'', ''1040'')', id, location, name)
$$;

-- Starring: at a location the person may order for, once per id.
select pg_temp.run('2', pg_temp.save('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-d000-0000000000a1', ' Monday '));
select pg_temp.run('2', pg_temp.save('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-d000-0000000000a1', 'Renamed by a retry'));
select pg_temp.expect('a retry keeps one favorite, as first saved', (select string_agg(name, '|') from public.favorite_orders where location_id = '00000000-0000-4000-d000-0000000000a1'), 'Monday');
select pg_temp.expect('the favorite has the location''s business', (select business_id::text from public.favorite_orders where id = '00000000-0000-4000-f000-000000000001'), '00000000-0000-4000-b000-00000000000a');
select pg_temp.run('3', pg_temp.save('00000000-0000-4000-f000-000000000002', '00000000-0000-4000-d000-0000000000a2', 'Cafeteria'));

select pg_temp.refused('a location the chef does not order for', 'not_allowed', '2', pg_temp.save('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-d000-0000000000a2', 'X'));
select pg_temp.refused('another client''s location', 'not_allowed', '4', pg_temp.save('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-d000-0000000000a1', 'X'));
select pg_temp.refused('someone who may only look', 'not_allowed', '5', pg_temp.save('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-d000-0000000000a1', 'X'));
select pg_temp.refused('the office', 'not_allowed', '1', pg_temp.save('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-d000-0000000000a1', 'X'));
select pg_temp.refused('an id kept at another location', 'not_allowed', '3', pg_temp.save('00000000-0000-4000-f000-000000000002', '00000000-0000-4000-d000-0000000000a1', 'X'));

insert into public.favorite_orders (id, business_id, location_id, name, lines, made_by)
  select gen_random_uuid(), '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', 'Filler ' || n, '[{"product_id":"00000000-0000-4000-8000-000000000001","quantity":1000}]', '00000000-0000-4000-a000-000000000002'
  from generate_series(1, 19) n;
select pg_temp.refused('a 21st favorite at a location', 'too_many', '3', pg_temp.save('00000000-0000-4000-f000-000000000004', '00000000-0000-4000-d000-0000000000a1', 'X'));
delete from public.favorite_orders where name like 'Filler %';

-- Name, days and time: anyone who orders there, not only who starred it.
select pg_temp.run('3', $q$select public.set_favorite($who, '00000000-0000-4000-f000-000000000001', 'Mon and Thu', '{4,1,4}', '08:30')$q$);
select pg_temp.expect('the days kept once each, in order', (select days::text || ' ' || ready_at::text || ' ' || name from public.favorite_orders where id = '00000000-0000-4000-f000-000000000001'), '{1,4} 08:30:00 Mon and Thu');
select pg_temp.refused('scheduling a favorite of a location not theirs', 'not_allowed', '4', $q$select public.set_favorite($who, '00000000-0000-4000-f000-000000000001', 'X', '{1}', '08:30')$q$);
select pg_temp.refused('scheduling a favorite removed meanwhile', 'stale', '3', $q$select public.set_favorite($who, '00000000-0000-4000-f000-0000000000ff', 'X', '{1}', '08:30')$q$);
select pg_temp.run('3', $q$select public.set_favorite_lines($who, '00000000-0000-4000-f000-000000000001', '[{"product_id":"00000000-0000-4000-8000-000000000001","quantity":5000}]')$q$);
select pg_temp.expect('its products replaced whole, its name kept', (select lines::text || ' ' || name from public.favorite_orders where id = '00000000-0000-4000-f000-000000000001'), '[{"quantity": 5000, "product_id": "00000000-0000-4000-8000-000000000001"}] Mon and Thu');
select pg_temp.refused('changing the products of a favorite of a location not theirs', 'not_allowed', '4', $q$select public.set_favorite_lines($who, '00000000-0000-4000-f000-000000000001', '[{"product_id":"00000000-0000-4000-8000-000000000001","quantity":1000}]')$q$);
select pg_temp.refused('changing the products of a favorite removed meanwhile', 'stale', '3', $q$select public.set_favorite_lines($who, '00000000-0000-4000-f000-0000000000ff', '[{"product_id":"00000000-0000-4000-8000-000000000001","quantity":1000}]')$q$);
select pg_temp.refused('a favorite with no products', 'invalid', '3', $q$select public.set_favorite_lines($who, '00000000-0000-4000-f000-000000000001', '[]')$q$);

-- Not today, once a day.
select pg_temp.run('2', $q$select public.skip_favorite($who, '00000000-0000-4000-f000-000000000001', '2026-12-04')$q$);
select pg_temp.run('2', $q$select public.skip_favorite($who, '00000000-0000-4000-f000-000000000001', '2026-12-04')$q$);
select pg_temp.expect('set aside once for the day', (select count(*)::text from public.favorite_skips), '1');
select pg_temp.refused('setting aside one not theirs', 'not_allowed', '4', $q$select public.skip_favorite($who, '00000000-0000-4000-f000-000000000001', '2026-12-04')$q$);

-- Reminders: each person's own.
select pg_temp.run('2', $q$select public.set_reminder($who, '00000000-0000-4000-d000-0000000000a1', '{4,1}', '09:30')$q$);
select pg_temp.run('2', $q$select public.set_reminder($who, '00000000-0000-4000-d000-0000000000a1', '{1,4,5}', '09:00')$q$);
select pg_temp.run('3', $q$select public.set_reminder($who, '00000000-0000-4000-d000-0000000000a1', '{2}', '07:00')$q$);
select pg_temp.expect('one reminder per person and location, saved whole', (select days::text || ' ' || remind_at::text from public.order_reminders where membership_id = '00000000-0000-4000-e000-000000000002'), '{1,4,5} 09:00:00');
select pg_temp.refused('a reminder where the chef does not order', 'not_allowed', '2', $q$select public.set_reminder($who, '00000000-0000-4000-d000-0000000000a2', '{1}', '09:00')$q$);
select pg_temp.refused('a reminder for someone who may only look', 'not_allowed', '5', $q$select public.set_reminder($who, '00000000-0000-4000-d000-0000000000a1', '{1}', '09:00')$q$);

-- Reading, through row-level security.
select pg_temp.expect('a chef reads the favorites of their own location only', pg_temp.as_person('2', 'select string_agg(name, ''|'' order by name) from public.favorite_orders'), 'Mon and Thu');
select pg_temp.expect('a head chef reads every location''s favorites of their client', pg_temp.as_person('3', 'select string_agg(name, ''|'' order by name) from public.favorite_orders'), 'Cafeteria|Mon and Thu');
select pg_temp.expect('someone who may only look reads them too', pg_temp.as_person('5', 'select count(*)::text from public.favorite_orders'), '2');
select pg_temp.expect('another client reads none', pg_temp.as_person('4', 'select count(*)::text from public.favorite_orders'), '0');
select pg_temp.expect('the business''s office reads its customers'' favorites, for viewing as one', pg_temp.as_person('1', 'select count(*)::text from public.favorite_orders'), '2');
select pg_temp.expect('the location''s people read what is set aside', pg_temp.as_person('3', 'select count(*)::text from public.favorite_skips'), '1');
select pg_temp.expect('another client reads nothing set aside', pg_temp.as_person('4', 'select count(*)::text from public.favorite_skips'), '0');
select pg_temp.expect('the office reads what is set aside', pg_temp.as_person('1', 'select count(*)::text from public.favorite_skips'), '1');
select pg_temp.expect('the office reads no one''s reminder', pg_temp.as_person('1', 'select count(*)::text from public.order_reminders'), '0');
select pg_temp.expect('each person reads their own reminder only', pg_temp.as_person('3', 'select string_agg(days::text, ''|'') from public.order_reminders'), '{2}');

-- Turning off, and removing.
select pg_temp.run('2', $q$select public.set_reminder($who, '00000000-0000-4000-d000-0000000000a1', '{}', '09:00')$q$);
select pg_temp.expect('no days turns the reminder off', (select count(*)::text from public.order_reminders where membership_id = '00000000-0000-4000-e000-000000000002'), '0');
select pg_temp.refused('removing a favorite of a location not theirs', 'not_allowed', '4', $q$select public.remove_favorite($who, '00000000-0000-4000-f000-000000000001')$q$);
select pg_temp.run('3', $q$select public.remove_favorite($who, '00000000-0000-4000-f000-000000000001')$q$);
select pg_temp.run('3', $q$select public.remove_favorite($who, '00000000-0000-4000-f000-000000000001')$q$);
select pg_temp.expect('removed, with what was set aside', (select count(*)::text from public.favorite_skips), '0');

-- Signed-in people read; no one writes directly; only the server calls the functions.
select pg_temp.expect('favorites can be read', has_table_privilege('authenticated', 'public.favorite_orders', 'select'), true);
select pg_temp.expect('set-aside favorites can be read', has_table_privilege('authenticated', 'public.favorite_skips', 'select'), true);
select pg_temp.expect('reminders can be read', has_table_privilege('authenticated', 'public.order_reminders', 'select'), true);
select pg_temp.expect('no one writes favorites directly', has_table_privilege('authenticated', 'public.favorite_orders', 'insert,update,delete'), false);
select pg_temp.expect('no one writes reminders directly', has_table_privilege('authenticated', 'public.order_reminders', 'insert,update,delete'), false);
do $$ declare who text; begin
  foreach who in array array['anon', 'authenticated'] loop
    if has_function_privilege(who, 'public.save_favorite(uuid, uuid, uuid, text, jsonb, text)', 'execute')
      or has_function_privilege(who, 'public.set_favorite(uuid, uuid, text, smallint[], time)', 'execute')
      or has_function_privilege(who, 'public.set_favorite_lines(uuid, uuid, jsonb)', 'execute')
      or has_function_privilege(who, 'public.remove_favorite(uuid, uuid)', 'execute')
      or has_function_privilege(who, 'public.skip_favorite(uuid, uuid, date)', 'execute')
      or has_function_privilege(who, 'public.set_reminder(uuid, uuid, smallint[], time)', 'execute') then
      raise exception 'FAILED: % may call a favorites function', who;
    end if;
  end loop;
end $$;
select pg_temp.expect('the two notices may be kept', private.notification_event_ok('order_reminder') and private.notification_event_ok('favorite_ready'), true);

select 'favorites: all passed' as result;
rollback;
