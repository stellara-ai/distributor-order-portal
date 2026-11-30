-- What saving a chef's order allows and refuses, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/save_chef_order.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 5) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.business_settings (business_id, next_order_number) values
  ('00000000-0000-4000-b000-00000000000a', 1001), ('00000000-0000-4000-b000-00000000000b', 1001);
insert into public.clients (id, business_id, name) values
  ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1'),
  ('00000000-0000-4000-c000-0000000000b1', '00000000-0000-4000-b000-00000000000b', 'B1');
insert into public.locations (id, business_id, client_id, name) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen'),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Cafeteria'),
  ('00000000-0000-4000-d000-0000000000b1', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-c000-0000000000b1', 'B kitchen');
-- 1 office A, 2 chef of the kitchen, 3 chef of all of A1, 4 a chef whose access was removed, 5 chef of B.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email, removed_at) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@test.invalid', null),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'Chef', '2@test.invalid', null),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Head chef', '3@test.invalid', null),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Gone', '4@test.invalid', now()),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000b1', true, 'Chef B', '5@test.invalid', null);
insert into public.membership_locations values
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');
insert into public.categories (id, business_id, name_en, name_es) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Dairy', 'Lácteos');
insert into public.products (id, business_id, category_id, name_en, name_es) values
  ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'Milk', 'Leche'),
  ('00000000-0000-4000-7000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'Eggs', 'Huevos');

-- An order of one location: milk, and a request with a chosen id.
create function pg_temp.an_order(place text, request text, more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('location_id', '00000000-0000-4000-d000-0000000000' || place, 'delivery_date', '2026-12-01', 'delivery_time', null, 'note', 'n',
    'items', jsonb_build_array(
      jsonb_build_object('product_id', '00000000-0000-4000-7000-0000000000a1', 'name_en', 'Milk', 'name_es', 'Leche', 'unit_en', '', 'unit_es', '', 'quantity', 2000, 'unit_price_cents', 100),
      jsonb_build_object('id', request, 'product_id', null, 'name_en', 'Basil', 'name_es', 'Basil', 'unit_en', '', 'unit_es', '', 'quantity', 1000))) || more
$$;
create function pg_temp.save(person text, action text, key text, seen int, contents jsonb) returns text language plpgsql as $$
declare result text;
begin
  set local role service_role;
  result := public.save_chef_order(('00000000-0000-4000-a000-00000000000' || person)::uuid, 'test', action, ('00000000-0000-4000-5000-' || key)::uuid, seen, contents);
  reset role;
  return result;
end $$;
create function pg_temp.refused(what text, wanted text, person text, action text, key text, seen int, contents jsonb) returns void language plpgsql as $$
begin
  begin
    perform pg_temp.save(person, action, key, seen, contents);
  exception when raise_exception then
    reset role;
    if sqlerrm <> wanted then raise exception 'FAILED %: refused with %, wanted %', what, sqlerrm, wanted; end if;
    return;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;
create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;

-- Sending
select pg_temp.expect('the first number', pg_temp.save('2', 'submit_order', '000000000001', 0, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001')), '1001');
select pg_temp.expect('the same send again', pg_temp.save('2', 'submit_order', '000000000001', 0, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001')), '1001');
select pg_temp.expect('one order', (select count(*) from public.orders where business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);
select pg_temp.expect('no number used twice or skipped', (select next_order_number from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000a'), 1002::bigint);
select pg_temp.expect('who sent it', (select placed_by_name from public.orders where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a'), 'Chef');
select pg_temp.expect('it is in the audit log once', (select count(*) from public.audit_log where business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);
select pg_temp.expect('the other business counts for itself', (select next_order_number from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000b'), 1001::bigint);

-- Who may not
select pg_temp.refused('a location they are not given', 'not_allowed', '2', 'submit_order', '000000000002', 0, pg_temp.an_order('a2', '00000000-0000-4000-6000-000000000002'));
select pg_temp.refused('the office as a chef', 'not_allowed', '1', 'submit_order', '000000000003', 0, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000003'));
select pg_temp.refused('access removed', 'not_allowed', '4', 'submit_order', '000000000004', 0, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000004'));
select pg_temp.refused('another business', 'not_allowed', '5', 'submit_order', '000000000005', 0, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000005'));
select pg_temp.refused('an action it does not know', 'not_allowed', '2', 'confirm_order', '000000000006', 1, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001', '{"reference":"1001","revision":2}'));

-- Changing
select pg_temp.expect('a change', pg_temp.save('3', 'change_order', '000000000010', 1, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001', '{"reference":"1001","revision":2,"note":"changed"}')), '1001');
select pg_temp.expect('the same change again', pg_temp.save('3', 'change_order', '000000000010', 1, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001', '{"reference":"1001","revision":2}')), '1001');
select pg_temp.expect('it went up once', (select revision from public.orders where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a'), 2);
select pg_temp.expect('it keeps who sent it', (select placed_by_name from public.orders where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a'), 'Chef');
select pg_temp.refused('an older version', 'stale', '2', 'change_order', '000000000011', 1, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001', '{"reference":"1001","revision":2}'));
select pg_temp.refused('an order of another location', 'not_allowed', '3', 'change_order', '000000000012', 2, pg_temp.an_order('a2', '00000000-0000-4000-6000-000000000001', '{"reference":"1001","revision":3}'));

-- A line of another order is never touched through its id.
select pg_temp.save('3', 'submit_order', '000000000020', 0, pg_temp.an_order('a2', '00000000-0000-4000-6000-000000000020'));
select pg_temp.refused('another order''s request', 'not_allowed', '2', 'change_order', '000000000021', 2, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000020', '{"reference":"1001","revision":3}'));
select pg_temp.expect('it is as it was', (select location_id from public.order_items where id = '00000000-0000-4000-6000-000000000020'), '00000000-0000-4000-d000-0000000000a2'::uuid);

-- What the office did to a line stays.
update public.order_items set quantity = 1000, original_quantity = 2000, changed_at = now() where order_id = (select id from public.orders where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a') and product_id is not null;
select pg_temp.save('2', 'change_order', '000000000030', 2, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001', '{"reference":"1001","revision":3}'));
select pg_temp.expect('the office''s mark', (select original_quantity from public.order_items where product_id is not null and order_id = (select id from public.orders where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a')), 2000);

-- Asking to cancel, then too late
select pg_temp.expect('asking', pg_temp.save('2', 'ask_to_cancel', null, 3, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001', '{"reference":"1001","revision":4,"cancel_request":{"at":"2026-11-26T09:00:00Z","by":"Chef"}}')), '1001');
select pg_temp.expect('it is asked', (select cancel_request ->> 'by' from public.orders where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a'), 'Chef');
update public.orders set status = 'confirmed', confirmed_at = now() where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.refused('a change after it is invoiced', 'closed', '2', 'change_order', '000000000040', 4, pg_temp.an_order('a1', '00000000-0000-4000-6000-000000000001', '{"reference":"1001","revision":5}'));

-- Only the server may call it.
do $$ declare who text; begin
  foreach who in array array['anon', 'authenticated'] loop
    if has_function_privilege(who, 'public.save_chef_order(uuid, text, text, uuid, int, jsonb)', 'execute') then raise exception 'FAILED: % may save', who; end if;
  end loop;
end $$;

select 'save_chef_order: all passed' as result;
rollback;
