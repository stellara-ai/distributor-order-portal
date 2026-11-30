-- Who sees prices and orders, and what the database refuses, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/orders.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 6) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.price_lists (id, business_id, name) values
  ('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A client''s list'),
  ('00000000-0000-4000-9000-0000000000a2', '00000000-0000-4000-b000-00000000000a', 'A location''s list'),
  ('00000000-0000-4000-9000-0000000000a3', '00000000-0000-4000-b000-00000000000a', 'Another client''s list'),
  ('00000000-0000-4000-9000-0000000000b1', '00000000-0000-4000-b000-00000000000b', 'B''s list');
insert into public.clients (id, business_id, name, price_list_id) values
  ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1', '00000000-0000-4000-9000-0000000000a1'),
  ('00000000-0000-4000-c000-0000000000a2', '00000000-0000-4000-b000-00000000000a', 'A2', '00000000-0000-4000-9000-0000000000a3'),
  ('00000000-0000-4000-c000-0000000000b1', '00000000-0000-4000-b000-00000000000b', 'B1', '00000000-0000-4000-9000-0000000000b1');
insert into public.locations (id, business_id, client_id, name, price_list_id) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'A1 kitchen', null),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'A1 cafeteria', '00000000-0000-4000-9000-0000000000a2'),
  ('00000000-0000-4000-d000-0000000000a3', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a2', 'A2 kitchen', null),
  ('00000000-0000-4000-d000-0000000000b1', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-c000-0000000000b1', 'B1 kitchen', null);
-- 1 office A, 2 driver A, 3 chef of the A1 kitchen, 4 chef of all of A1, 5 office B, 6 stranger.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office A', '1@test.invalid'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), null, false, 'Driver A', '2@test.invalid'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'Chef', '3@test.invalid'),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Head chef', '4@test.invalid'),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '5@test.invalid');
insert into public.membership_locations values
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');

insert into public.categories (id, business_id, name_en, name_es) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Produce', 'Verduras'),
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-b000-00000000000b', 'Produce', 'Verduras');
insert into public.products (id, business_id, category_id, item_code, name_en, name_es) values
  ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'X', 'Milk', 'Leche'),
  ('00000000-0000-4000-7000-0000000000b1', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-8000-0000000000b1', 'X', 'Milk', 'Leche');
insert into public.price_list_items (price_list_id, product_id, business_id, price_cents)
  select l.id, p.id, p.business_id, 100 from public.price_lists l join public.products p using (business_id) where l.id::text like '00000000-0000-4000-9000-%';

insert into public.orders (id, business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, delivery_date)
  select ('00000000-0000-4000-f000-0000000000' || right(l.id::text, 2))::uuid, l.business_id, l.client_id, l.id, '1' || (row_number() over (order by l.id)),
    case when l.business_id = '00000000-0000-4000-b000-00000000000a' then '00000000-0000-4000-e000-000000000001'::uuid else '00000000-0000-4000-e000-000000000005'::uuid end, 'x', 'x@x', '2026-12-01'
  from public.locations l where l.id::text like '00000000-0000-4000-d000-%';
insert into public.order_items (business_id, order_id, location_id, position, name_en, name_es, quantity)
  select business_id, id, location_id, 0, 'Milk', 'Leche', 1000 from public.orders where id::text like '00000000-0000-4000-f000-%';
insert into public.order_submissions (submit_key, business_id, order_id)
  select gen_random_uuid(), business_id, id from public.orders where id::text like '00000000-0000-4000-f000-%';
insert into storage.objects (bucket_id, name) values
  ('product-photos', '00000000-0000-4000-b000-00000000000a/a.webp'), ('product-photos', '00000000-0000-4000-b000-00000000000b/b.webp');

create function pg_temp.seen(person text) returns jsonb language plpgsql as $$
declare t text; n int; result jsonb := '{}';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  foreach t in array array['categories','products','price_lists','price_list_items','orders','order_items','order_submissions'] loop
    execute format('select count(*) from public.%I', t) into n;
    result := result || jsonb_build_object(t, n);
  end loop;
  select count(*) into n from storage.objects where bucket_id = 'product-photos';
  reset role;
  return result || jsonb_build_object('photos', n);
end $$;
create function pg_temp.expect(what text, got jsonb, wanted jsonb) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: read %, wanted %', what, got, wanted; end if; end $$;

select pg_temp.expect('office A', pg_temp.seen('1'), '{"categories":1,"products":1,"price_lists":3,"price_list_items":3,"orders":3,"order_items":3,"order_submissions":3,"photos":1}');
select pg_temp.expect('driver A reads no prices', pg_temp.seen('2'), '{"categories":1,"products":1,"price_lists":0,"price_list_items":0,"orders":3,"order_items":3,"order_submissions":3,"photos":1}');
select pg_temp.expect('a chef reads their client''s list and their location''s orders', pg_temp.seen('3'), '{"categories":1,"products":1,"price_lists":1,"price_list_items":1,"orders":1,"order_items":1,"order_submissions":1,"photos":1}');
select pg_temp.expect('a head chef reads both lists of their client', pg_temp.seen('4'), '{"categories":1,"products":1,"price_lists":2,"price_list_items":2,"orders":2,"order_items":2,"order_submissions":2,"photos":1}');
select pg_temp.expect('office B', pg_temp.seen('5'), '{"categories":1,"products":1,"price_lists":1,"price_list_items":1,"orders":1,"order_items":1,"order_submissions":1,"photos":1}');
select pg_temp.expect('a stranger', pg_temp.seen('6'), '{"categories":0,"products":0,"price_lists":0,"price_list_items":0,"orders":0,"order_items":0,"order_submissions":0,"photos":0}');

create function pg_temp.refused(what text, as_role text, statement text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}', true);
  execute format('set local role %I', as_role);
  begin
    execute statement;
    set constraints all immediate;
  exception when insufficient_privilege or foreign_key_violation or check_violation or unique_violation then
    reset role; return;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;
do $$ declare t text; begin
  foreach t in array array['categories','products','price_lists','price_list_items','orders','order_items','order_submissions'] loop
    perform pg_temp.refused('insert into ' || t, 'authenticated', format('insert into public.%I default values', t));
    perform pg_temp.refused('delete from ' || t, 'authenticated', format('delete from public.%I', t));
    perform pg_temp.refused('signed out read of ' || t, 'anon', format('select 1 from public.%I', t));
  end loop;
end $$;
select pg_temp.refused('change a price', 'authenticated', 'update public.price_list_items set price_cents = 1');
select pg_temp.refused('change an order', 'authenticated', 'update public.orders set note = ''x''');
select pg_temp.refused('a photo put in from the app', 'authenticated', $q$insert into storage.objects (bucket_id, name) values ('product-photos', '00000000-0000-4000-b000-00000000000a/c.webp')$q$);
select pg_temp.refused('a product of B on a list of A', 'service_role', $q$insert into public.price_list_items values ('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-7000-0000000000b1', '00000000-0000-4000-b000-00000000000a', 1)$q$);
select pg_temp.refused('a client of A on a list of B', 'service_role', $q$update public.clients set price_list_id = '00000000-0000-4000-9000-0000000000b1' where id = '00000000-0000-4000-c000-0000000000a1'$q$);
select pg_temp.refused('a line of B''s product on an order of A', 'service_role', $q$insert into public.order_items (business_id, order_id, location_id, position, product_id, name_en, name_es, quantity) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-f000-0000000000a1', '00000000-0000-4000-d000-0000000000a1', 1, '00000000-0000-4000-7000-0000000000b1', 'x', 'x', 1)$q$);
select pg_temp.refused('a line at another location than its order', 'service_role', $q$insert into public.order_items (business_id, order_id, location_id, position, name_en, name_es, quantity) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-f000-0000000000a1', '00000000-0000-4000-d000-0000000000a2', 1, 'x', 'x', 1)$q$);
select pg_temp.refused('two orders with one number', 'service_role', $q$update public.orders set reference = '11' where id = '00000000-0000-4000-f000-0000000000a2'$q$);
select pg_temp.refused('a confirmed order without its time', 'service_role', $q$update public.orders set status = 'confirmed' where id = '00000000-0000-4000-f000-0000000000a1'$q$);
select pg_temp.refused('one send made into two orders', 'service_role', $q$insert into public.order_submissions (submit_key, business_id, order_id) select submit_key, business_id, order_id from public.order_submissions limit 1$q$);
select pg_temp.refused('a negative quantity', 'service_role', 'update public.order_items set quantity = -1');

select 'orders: all passed' as result;
rollback;
