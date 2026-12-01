-- Checked addresses: saved beside the lines for the business, a client and a location, cleared when
-- typed by hand, refused when malformed; and the day's lookup cap. Invented data, undone at the end.
--   npx supabase db query --remote --yes -f supabase/tests/addresses.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 3) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1');
-- 1 Administrador of A, 2 Chofer of A (neither clients nor settings), 3 Administrador of B.
insert into public.memberships (business_id, user_id, role_id, name, email) values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), 'Office', '1@test.invalid'),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), 'Driver', '2@test.invalid'),
  ('00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), 'Office B', '3@test.invalid');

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
  exception when raise_exception or check_violation then
    reset role;
    if sqlerrm <> wanted and not (wanted = 'check' and sqlstate = '23514') then raise exception 'FAILED %: refused with %, wanted %', what, sqlerrm, wanted; end if;
    return;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;
create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;

-- An invented place.
create function pg_temp.place() returns jsonb language sql as $$
  select '{"placeId": "place-1", "street": "100 Example Rd", "unit": "", "city": "Coral Gables", "state": "FL", "zip": "33100", "country": "US"}'::jsonb
$$;

-- A client's billing address, checked, then typed by hand
select pg_temp.run('1', format('select public.save_client($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', ''A1'', array[''100 Example Rd'', ''Coral Gables, FL 33100''], null, true, %L)', pg_temp.place()));
select pg_temp.expect('the client keeps the checked parts', (select billing_address_place ->> 'city' from public.clients where id = '00000000-0000-4000-c000-0000000000a1'), 'Coral Gables');
select pg_temp.run('1', 'select public.save_client($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', ''A1'', array[''Typed by hand''], null, true)');
select pg_temp.expect('typed by hand: no checked parts', (select billing_address_place from public.clients where id = '00000000-0000-4000-c000-0000000000a1'), null::jsonb);

-- A new location with its address checked
select pg_temp.run('1', format('select public.save_location($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', null, ''Kitchen'', array[''100 Example Rd''], true, '''', '''', array[]::text[], %L)', pg_temp.place()));
select pg_temp.expect('the location keeps its place id', (select address_place ->> 'placeId' from public.locations where name = 'Kitchen' and client_id = '00000000-0000-4000-c000-0000000000a1'), 'place-1');
select pg_temp.refused('coordinates are not kept', 'check', '1', format('select public.save_location($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', null, ''Dock'', array[''x''], true, '''', '''', array[]::text[], %L)', pg_temp.place() || '{"lat": 25.75}'));
select pg_temp.refused('a malformed place', 'check', '1', 'select public.save_location($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', null, ''Pantry'', array[''x''], true, '''', '''', array[]::text[], ''{"street": "no place id"}'')');

-- The business's address, saved with its lines, and cleared
select pg_temp.run('1', format('select public.save_business_settings($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, ''{}'')', jsonb_build_object('business.address', jsonb_build_array('100 Example Rd'), 'business.addressPlace', pg_temp.place())));
select pg_temp.expect('the business keeps the checked parts', (select address_place ->> 'placeId' from public.businesses where id = '00000000-0000-4000-b000-00000000000a'), 'place-1');
select pg_temp.run('1', 'select public.save_business_settings($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''{"business.addressPlace": null}'', ''{}'')');
select pg_temp.expect('and cleared', (select address_place from public.businesses where id = '00000000-0000-4000-b000-00000000000a'), null::jsonb);

-- The day's lookups
select pg_temp.refused('a driver looks an address up', 'not_allowed', '2', 'select public.take_address_lookup($who, ''00000000-0000-4000-b000-00000000000a'', ''suggest'')');
select pg_temp.refused('another business''s office', 'not_allowed', '3', 'select public.take_address_lookup($who, ''00000000-0000-4000-b000-00000000000a'', ''suggest'')');
select pg_temp.expect('a lookup is counted', pg_temp.run('1', 'select public.take_address_lookup($who, ''00000000-0000-4000-b000-00000000000a'', ''suggest'')'), 'true');
-- The cap is across all businesses: B has spent the rest of today's typing lookups.
insert into public.address_lookups (business_id, day, kind, count) values ('00000000-0000-4000-b000-00000000000b', (now() at time zone 'utc')::date, 'suggest', 299)
  on conflict (business_id, day, kind) do update set count = excluded.count;
select pg_temp.expect('none past the day''s cap', pg_temp.run('1', 'select public.take_address_lookup($who, ''00000000-0000-4000-b000-00000000000a'', ''suggest'')'), 'false');
select pg_temp.expect('picks are counted apart', pg_temp.run('1', 'select public.take_address_lookup($who, ''00000000-0000-4000-b000-00000000000a'', ''pick'')'), 'true');
-- Checks have their own, smaller cap.
insert into public.address_lookups (business_id, day, kind, count) values ('00000000-0000-4000-b000-00000000000b', (now() at time zone 'utc')::date, 'check', 160);
select pg_temp.expect('no check past 160 a day', pg_temp.run('1', 'select public.take_address_lookup($who, ''00000000-0000-4000-b000-00000000000a'', ''check'')'), 'false');

do $$ declare who text; name text; begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach name in array array['public.take_address_lookup(uuid, uuid, text)', 'public.save_client(uuid, text, uuid, uuid, text, text[], text, boolean, jsonb)', 'public.save_location(uuid, text, uuid, uuid, uuid, text, text[], boolean, text, text, text[], jsonb)'] loop
      if has_function_privilege(who, name, 'execute') then raise exception 'FAILED: % may call %', who, name; end if;
    end loop;
    if has_table_privilege(who, 'public.address_lookups', 'select') and exists (select 1 from pg_policies where tablename = 'address_lookups') then
      raise exception 'FAILED: % may read the lookups', who;
    end if;
  end loop;
end $$;

select 'addresses: all passed' as result;
rollback;
