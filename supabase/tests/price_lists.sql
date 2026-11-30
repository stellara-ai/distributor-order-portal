-- Price lists: who may keep them and give them out, copying, the default for new clients, prices
-- set and taken off, a list in use, and saving a client's price from an order line with no list.
-- Invented data, undone at the end.
--   npx supabase db query --remote -f supabase/tests/price_lists.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 3) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.business_settings (business_id) values ('00000000-0000-4000-b000-00000000000a'), ('00000000-0000-4000-b000-00000000000b');
-- 1 Administrador of A, 2 a client's person of A, 3 Administrador of B.
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Before any list');
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@test.invalid'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Chef', '2@test.invalid'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '3@test.invalid');
insert into public.locations (id, business_id, client_id, name) values ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen');
insert into public.categories (id, business_id, name_en, name_es) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Produce', 'Frutas');
insert into public.products (id, business_id, category_id, item_code, name_en, name_es) values
  ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'P A', 'Apple', 'Manzana'),
  ('00000000-0000-4000-7000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'P P', 'Pear', 'Pera');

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
  exception
    when raise_exception then
      reset role;
      if sqlerrm <> wanted then raise exception 'FAILED %: refused with %, wanted %', what, sqlerrm, wanted; end if;
      return;
    when unique_violation then
      reset role;
      if wanted <> 'unique' then raise exception 'FAILED %: refused as a duplicate, wanted %', what, wanted; end if;
      return;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;
create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.save(list text, name text, copy text, make_default boolean) returns text language sql as $$
  select format('select public.save_price_list($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, %L, %L, %L)', list, name, copy, make_default)
$$;
create function pg_temp.prices(list uuid, changes jsonb) returns text language sql as $$
  select format('select public.set_prices($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, %L)', list, changes)
$$;
create temp table made (name text primary key, id uuid);

-- Who may not
select pg_temp.refused('a client''s person makes a list', 'not_allowed', '2', pg_temp.save(null, 'X', null, false));
select pg_temp.refused('another business makes a list', 'not_allowed', '3', pg_temp.save(null, 'X', null, false));

-- A list, its prices, a copy, and the default
insert into made select 'main', pg_temp.run('1', pg_temp.save(null, ' Hospitals ', null, true))::uuid;
select pg_temp.expect('named, trimmed', (select name from public.price_lists where id = (select id from made where name = 'main')), 'Hospitals');
select pg_temp.expect('the default', (select default_price_list_id from public.businesses where id = '00000000-0000-4000-b000-00000000000a'), (select id from made where name = 'main'));
select pg_temp.expect('two prices set', pg_temp.run('1', pg_temp.prices((select id from made where name = 'main'), '[{"product_id": "00000000-0000-4000-7000-0000000000a1", "price_cents": 4800}, {"product_id": "00000000-0000-4000-7000-0000000000a2", "price_cents": 1598}]')), '2');
select pg_temp.run('1', pg_temp.prices((select id from made where name = 'main'), '[{"product_id": "00000000-0000-4000-7000-0000000000a1", "price_cents": 5200}]'));
select pg_temp.expect('a price changed', (select price_cents from public.price_list_items where price_list_id = (select id from made where name = 'main') and product_id = '00000000-0000-4000-7000-0000000000a1'), 5200);
select pg_temp.refused('another business''s product', 'invalid', '1', pg_temp.prices((select id from made where name = 'main'), '[{"product_id": "00000000-0000-4000-7000-0000000000b9", "price_cents": 1}]'));
select pg_temp.refused('a name in use, whatever its case', 'unique', '1', pg_temp.save(null, 'HOSPITALS', null, false));
insert into made select 'copy', pg_temp.run('1', pg_temp.save(null, 'Hotels', (select id::text from made where name = 'main'), false))::uuid;
select pg_temp.expect('a copy has the same prices', (select count(*) from public.price_list_items where price_list_id = (select id from made where name = 'copy')), 2::bigint);
select pg_temp.run('1', pg_temp.prices((select id from made where name = 'copy'), '[{"product_id": "00000000-0000-4000-7000-0000000000a2", "price_cents": null}]'));
select pg_temp.expect('a product taken off', (select count(*) from public.price_list_items where price_list_id = (select id from made where name = 'copy')), 1::bigint);

-- A new client starts with the default; a client always has a list, a location may use its own
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a2', '00000000-0000-4000-b000-00000000000a', 'New');
select pg_temp.expect('a new client starts with the default', (select price_list_id from public.clients where id = '00000000-0000-4000-c000-0000000000a2'), (select id from made where name = 'main'));
select pg_temp.refused('a client without a list', 'invalid', '1', format('select public.assign_price_list($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', null, null)'));
select pg_temp.run('1', format('select public.assign_price_list($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', null, ''00000000-0000-4000-d000-0000000000a1'', %L)', (select id from made where name = 'copy')));
select pg_temp.expect('a location''s own list', (select price_list_id from public.locations where id = '00000000-0000-4000-d000-0000000000a1'), (select id from made where name = 'copy'));
select pg_temp.refused('a list in use is kept', 'in_use', '1', format('select public.remove_price_list($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L)', (select id from made where name = 'copy')));
select pg_temp.run('1', format('select public.assign_price_list($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', null, ''00000000-0000-4000-d000-0000000000a1'', null)'));
select pg_temp.run('1', format('select public.remove_price_list($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L)', (select id from made where name = 'copy')));
select pg_temp.expect('a list no one uses is taken away', (select count(*) from public.price_lists where id = (select id from made where name = 'copy')), 0::bigint);
select pg_temp.refused('the default is kept', 'in_use', '1', format('select public.remove_price_list($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L)', (select id from made where name = 'main')));

-- Saving a client's price from an order line where there is no list no longer fails the save
select pg_temp.expect('the guard is in save_office_order', position('where price_list is not null' in pg_get_functiondef('public.save_office_order(uuid,text,text,uuid,text,integer,jsonb,jsonb)'::regprocedure)) > 0, true);

do $$ declare who text; name text; begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach name in array array['public.save_price_list(uuid, text, uuid, uuid, text, uuid, boolean)', 'public.remove_price_list(uuid, text, uuid, uuid)', 'public.set_prices(uuid, text, uuid, uuid, jsonb)', 'public.assign_price_list(uuid, text, uuid, uuid, uuid, uuid)'] loop
      if has_function_privilege(who, name, 'execute') then raise exception 'FAILED: % may call %', who, name; end if;
    end loop;
  end loop;
end $$;

select 'price_lists: all passed' as result;
rollback;
