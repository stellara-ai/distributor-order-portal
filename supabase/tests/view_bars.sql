-- What saving a person's views bar allows and refuses, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/view_bars.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 5) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.business_settings (business_id) values ('00000000-0000-4000-b000-00000000000a'), ('00000000-0000-4000-b000-00000000000b');
insert into public.price_lists (id, business_id, name) values ('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'List');
insert into public.clients (id, business_id, name, price_list_id) values
  ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1', '00000000-0000-4000-9000-0000000000a1');
-- 1 office A, 2 chef A, 3 office A (a second person), 5 office B.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email, removed_at) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Ana', '1@test.invalid', null),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Chef', '2@test.invalid', null),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Luis', '3@test.invalid', null),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '5@test.invalid', null);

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
create function pg_temp.bar(views text) returns text language sql as $$
  select format('select public.set_view_bar($who, ''00000000-0000-4000-b000-00000000000a'', %L::text[])', views)
$$;
create function pg_temp.bar_of(person text) returns text[] language sql as $$
  select views from public.view_bars where business_id = '00000000-0000-4000-b000-00000000000a' and user_id = ('00000000-0000-4000-a000-00000000000' || person)::uuid
$$;

-- Views: 1's own, 3's shared, 3's private, and one in business B.
select pg_temp.run('1', $q$select public.save_view($who, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-f000-000000000001', 'Mine', '{}', false)$q$);
select pg_temp.run('3', $q$select public.save_view($who, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-f000-000000000003', 'Luis shared', '{}', true)$q$);
select pg_temp.run('3', $q$select public.save_view($who, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-f000-000000000004', 'Luis private', '{}', false)$q$);
select pg_temp.run('5', $q$select public.save_view($who, '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-f000-000000000005', 'Other business', '{}', true)$q$);
select pg_temp.expect('a view keeps its maker''s name', (select maker_name from public.saved_views where id = '00000000-0000-4000-f000-000000000003'), 'Luis');

-- Built in, the person's own and a shared one, in the person's order; saving it again is the same.
select pg_temp.run('1', pg_temp.bar('{confirmed,00000000-0000-4000-f000-000000000003,ready,00000000-0000-4000-f000-000000000001}'));
select pg_temp.run('1', pg_temp.bar('{confirmed,00000000-0000-4000-f000-000000000003,ready,00000000-0000-4000-f000-000000000001}'));
select pg_temp.expect('the bar in its order', pg_temp.bar_of('1'), '{confirmed,00000000-0000-4000-f000-000000000003,ready,00000000-0000-4000-f000-000000000001}'::text[]);
select pg_temp.run('1', pg_temp.bar('{}'));
select pg_temp.expect('an empty bar is a bar', pg_temp.bar_of('1'), '{}'::text[]);
select pg_temp.expect('another person''s bar is untouched', pg_temp.bar_of('3'), null::text[]);

-- What is refused.
select pg_temp.refused('six views', 'invalid_input', '1', pg_temp.bar('{ready,needsLook,confirmed,00000000-0000-4000-f000-000000000001,00000000-0000-4000-f000-000000000003,ready}'));
select pg_temp.refused('the same view twice', 'invalid_input', '1', pg_temp.bar('{ready,ready}'));
select pg_temp.refused('All on the bar', 'unknown_view', '1', pg_temp.bar('{all}'));
select pg_temp.refused('a view not shared with them', 'unknown_view', '1', pg_temp.bar('{00000000-0000-4000-f000-000000000004}'));
select pg_temp.refused('a view of another business', 'unknown_view', '1', pg_temp.bar('{00000000-0000-4000-f000-000000000005}'));
select pg_temp.refused('a view that does not exist', 'unknown_view', '1', pg_temp.bar('{00000000-0000-4000-f000-0000000000ff}'));
select pg_temp.refused('a customer', 'not_allowed', '2', pg_temp.bar('{ready}'));
select pg_temp.refused('the office of another business', 'not_allowed', '5', pg_temp.bar('{ready}'));

-- Reading, through row-level security: each person their own bar, their own views and those shared in their business.
select pg_temp.run('3', pg_temp.bar('{needsLook}'));
select pg_temp.expect('one''s own bar is read', pg_temp.as_person('3', 'select views::text from public.view_bars'), '{needsLook}');
select pg_temp.expect('another person''s bar is not read', pg_temp.as_person('3', 'select count(*)::text from public.view_bars where user_id <> auth.uid()'), '0');
select pg_temp.expect('their own views are read, not another person''s private one nor another business''s shared one',
  pg_temp.as_person('3', 'select string_agg(name, ''|'' order by name) from public.saved_views'), 'Luis private|Luis shared');
select pg_temp.expect('a view shared by another person is read', pg_temp.as_person('1', 'select string_agg(name, ''|'' order by name) from public.saved_views'), 'Luis shared|Mine');
select pg_temp.expect('a customer reads no views', pg_temp.as_person('2', 'select count(*)::text from public.saved_views'), '0');
select pg_temp.expect('a customer reads no bar', pg_temp.as_person('2', 'select count(*)::text from public.view_bars'), '0');

-- Signed-in people may read both tables (row-level security decides which rows); no one may write them directly.
select pg_temp.expect('the office may read saved views', has_table_privilege('authenticated', 'public.saved_views', 'select'), true);
select pg_temp.expect('the office may read its bar', has_table_privilege('authenticated', 'public.view_bars', 'select'), true);
select pg_temp.expect('no one writes a bar directly', has_table_privilege('authenticated', 'public.view_bars', 'insert,update,delete'), false);
select pg_temp.expect('no one writes a view directly', has_table_privilege('authenticated', 'public.saved_views', 'insert,update,delete'), false);

do $$ declare who text; begin
  foreach who in array array['anon', 'authenticated'] loop
    if has_function_privilege(who, 'public.set_view_bar(uuid, uuid, text[])', 'execute') then raise exception 'FAILED: % may call set_view_bar', who; end if;
    if has_function_privilege(who, 'public.save_view(uuid, uuid, uuid, text, jsonb, boolean)', 'execute') then raise exception 'FAILED: % may call save_view', who; end if;
  end loop;
end $$;

select 'view_bars: all passed' as result;
rollback;
