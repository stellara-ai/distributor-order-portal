-- Who reads an order's history, and what each step keeps, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/order_history.sql
begin;

insert into auth.users (id, email) select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 5) n;
insert into public.businesses (id, name) values ('00000000-0000-4000-b000-00000000000a', 'A'), ('00000000-0000-4000-b000-00000000000b', 'B');
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Client');
insert into public.locations (id, business_id, client_id, name) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen'),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Cafeteria');
-- 1 office, 2 chef of the kitchen, 3 office of B, 4 chef of the cafeteria only, 5 nobody.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Olga', '1@x.x'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'Chef', '2@x.x'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '3@x.x'),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'Other chef', '4@x.x');
insert into public.membership_locations values
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a'),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');
insert into public.orders (id, business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, delivery_date, note)
values ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-d000-0000000000a1',
  '1001', '00000000-0000-4000-e000-000000000002', 'Chef', 'x@x', current_date + 1, 'Back door');
insert into public.order_items (business_id, order_id, location_id, position, name_en, name_es, unit_en, unit_es, quantity)
values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-f000-000000000001', '00000000-0000-4000-d000-0000000000a1', 0, 'Milk', 'Leche', 'Case', 'Caja', 2000);

-- The chef sends it, then the office changes the milk.
insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-e000-000000000002', 'test', 'submit_order', 'order', '00000000-0000-4000-f000-000000000001', '{"reference":"1001"}');
update public.order_items set quantity = 3000 where order_id = '00000000-0000-4000-f000-000000000001';
insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-e000-000000000001', 'test', 'edit_line', 'order', '00000000-0000-4000-f000-000000000001', '{"reference":"1001"}');

create function pg_temp.expect(what text, got text, wanted text) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.history(person int, place text) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  -- In the order the function gives (steps in one transaction share a time).
  select coalesce(string_agg(h.action || ':' || coalesce(h.by_name, 'office') || ':' || (h.after -> 'items' -> 0 ->> 'quantity'), ',' order by h.n), '')
  into result from public.order_history(('00000000-0000-4000-d000-0000000000' || place)::uuid, '1001') with ordinality h(at, action, by_name, by_office, after, before, n);
  reset role;
  return result;
end $$;
create function pg_temp.befores(person int) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select string_agg(coalesce(h.before -> 'items' -> 0 ->> 'quantity', '-'), ',' order by h.n)
  into result from public.order_history('00000000-0000-4000-d000-0000000000a1', '1001') with ordinality h(at, action, by_name, by_office, after, before, n);
  reset role;
  return result;
end $$;

-- Each step keeps the order as it left it.
select pg_temp.expect('the step keeps the order', (select string_agg(details -> 'after' -> 'items' -> 0 ->> 'quantity', ',' order by id) from public.audit_log where entity_id = '00000000-0000-4000-f000-000000000001'), '2000,3000');
select pg_temp.expect('and its note', (select details -> 'after' ->> 'note' from public.audit_log where entity_id = '00000000-0000-4000-f000-000000000001' order by id limit 1), 'Back door');

select pg_temp.expect('the office, with names', pg_temp.history(1, 'a1'), 'submit_order:Chef:2000,edit_line:Olga:3000');
-- The office's product changes start hidden from customers (owner, 2026-12-12); a business may show them, the office unnamed.
select pg_temp.expect('the chef of it, not the office''s product change', pg_temp.history(2, 'a1'), 'submit_order:Chef:2000');
insert into public.event_settings (business_id, side, event, setting, value) values ('00000000-0000-4000-b000-00000000000a', 'customers', 'products_changed', 'page', true);
select pg_temp.expect('shown when the business says, the office unnamed', pg_temp.history(2, 'a1'), 'submit_order:Chef:2000,edit_line:office:3000');
delete from public.event_settings where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('another business', pg_temp.history(3, 'a1'), '');
select pg_temp.expect('a chef of another location', pg_temp.history(4, 'a1'), '');
select pg_temp.expect('a stranger', pg_temp.history(5, 'a1'), '');

-- The office seeing as a customer reads what the customer reads; nobody else may.
create function pg_temp.as_customer(person int) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select coalesce(string_agg(h.action || ':' || coalesce(h.by_name, 'office'), ',' order by h.at), '')
  into result from public.customer_order_history('00000000-0000-4000-d000-0000000000a1', '1001') h;
  reset role;
  return result;
end $$;
select pg_temp.expect('the office as the customer', pg_temp.as_customer(1), 'submit_order:Chef');
select pg_temp.expect('the customer as itself', pg_temp.as_customer(2), 'submit_order:Chef');
select pg_temp.expect('another business, as a customer', pg_temp.as_customer(3), '');
select pg_temp.expect('a stranger, as a customer', pg_temp.as_customer(5), '');

-- What of the office's work the location's people see: the order list follows the history's switches.
create function pg_temp.shown(person int) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select coalesce(public.customer_events('00000000-0000-4000-d000-0000000000a1')::text, '-') into result;
  reset role;
  return result;
end $$;
select pg_temp.expect('the chef: day and kept, not product changes', pg_temp.shown(2), '{"kept": true, "day_changed": true, "products_changed": false}');
select pg_temp.expect('the office reads it too', pg_temp.shown(1), '{"kept": true, "day_changed": true, "products_changed": false}');
select pg_temp.expect('another business reads nothing', pg_temp.shown(3), '-');
select pg_temp.expect('a stranger reads nothing', pg_temp.shown(5), '-');
select pg_temp.expect('asked through another location', pg_temp.history(4, 'a2'), '');


-- The office corrects a price, confirms, undoes the confirmation and confirms again.
update public.order_items set unit_price_cents = 1250 where order_id = '00000000-0000-4000-f000-000000000001';
insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details) values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-e000-000000000001', 'test', 'edit_line', 'order', '00000000-0000-4000-f000-000000000001', '{"reference":"1001"}'),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-e000-000000000001', 'test', 'confirm_order', 'order', '00000000-0000-4000-f000-000000000001', '{"reference":"1001"}'),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-e000-000000000001', 'test', 'undo_confirm', 'order', '00000000-0000-4000-f000-000000000001', '{"reference":"1001"}'),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-e000-000000000001', 'test', 'confirm_order', 'order', '00000000-0000-4000-f000-000000000001', '{"reference":"1001"}');
select pg_temp.expect('the office sees every step', pg_temp.history(1, 'a1'), 'submit_order:Chef:2000,edit_line:Olga:3000,edit_line:Olga:3000,confirm_order:Olga:3000,undo_confirm:Olga:3000,confirm_order:Olga:3000');
select pg_temp.expect('the chef: no product change, no undone confirmation', pg_temp.history(2, 'a1'), 'submit_order:Chef:2000,confirm_order:office:3000,confirm_order:office:3000');
-- With product changes shown, still no price-only edit.
insert into public.event_settings (business_id, side, event, setting, value) values ('00000000-0000-4000-b000-00000000000a', 'customers', 'products_changed', 'page', true);
select pg_temp.expect('shown: no price-only edit, no undone confirmation', pg_temp.history(2, 'a1'), 'submit_order:Chef:2000,edit_line:office:3000,confirm_order:office:3000,confirm_order:office:3000');
delete from public.event_settings where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('each step carries the order before it', pg_temp.befores(1), '-,2000,3000,3000,3000,3000');

do $$ begin
  if has_function_privilege('anon', 'public.order_history(uuid, text)', 'execute') then raise exception 'FAILED: signed out may call it'; end if;
end $$;

select 'order_history: all passed' as result;
rollback;
