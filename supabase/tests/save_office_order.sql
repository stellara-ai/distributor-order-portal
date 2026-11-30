-- What the office's changes allow and refuse, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/save_office_order.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 5) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.business_settings (business_id) values ('00000000-0000-4000-b000-00000000000a'), ('00000000-0000-4000-b000-00000000000b');
insert into public.price_lists (id, business_id, name) values ('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'List');
insert into public.clients (id, business_id, name, price_list_id) values
  ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1', '00000000-0000-4000-9000-0000000000a1');
insert into public.locations (id, business_id, client_id, name) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen');
-- 1 office A, 2 chef, 3 driver A, 4 office A removed, 5 office B.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email, removed_at) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@test.invalid', null),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Chef', '2@test.invalid', null),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), null, false, 'Driver', '3@test.invalid', null),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Gone', '4@test.invalid', now()),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '5@test.invalid', null);
-- Driver A's role here does not invoice (a business's Driver role does by default).
update public.roles set permissions = array_remove(permissions, 'orders.invoice')
where business_id = '00000000-0000-4000-b000-00000000000a' and ready = 'driver';
insert into public.categories (id, business_id, name_en, name_es) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Dairy', 'Lácteos');
insert into public.products (id, business_id, category_id, name_en, name_es) values
  ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'Milk', 'Leche'),
  ('00000000-0000-4000-7000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'Oat milk', 'Avena');
insert into public.price_list_items values ('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 100);
insert into public.orders (id, business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, delivery_date)
  select ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-d000-0000000000a1', '100' || n, '00000000-0000-4000-e000-000000000002', 'Chef', '2@test.invalid', '2026-12-01'
  from generate_series(1, 4) n;
insert into public.order_items (id, business_id, order_id, location_id, position, product_id, name_en, name_es, quantity, unit_price_cents)
  select ('00000000-0000-4000-6000-0000000000' || n || '1')::uuid, '00000000-0000-4000-b000-00000000000a', ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-d000-0000000000a1', 0, '00000000-0000-4000-7000-0000000000a1', 'Milk', 'Leche', 2000, case when n = 3 then null else 100 end from generate_series(1, 4) n;
insert into public.order_items (id, business_id, order_id, location_id, position, name_en, name_es, quantity)
  select ('00000000-0000-4000-6000-0000000000' || n || '2')::uuid, '00000000-0000-4000-b000-00000000000a', ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-d000-0000000000a1', 1, 'Basil', 'Basil', 1000 from generate_series(1, 4) n;

create function pg_temp.line(product text, id text, quantity int, price int, more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('product_id', case when product is not null then '00000000-0000-4000-7000-0000000000' || product end, 'id', case when id is not null then '00000000-0000-4000-6000-0000000000' || id end,
    'name_en', 'x', 'name_es', 'x', 'unit_en', '', 'unit_es', '', 'quantity', quantity, 'unit_price_cents', price) || more
$$;
create function pg_temp.contents(items jsonb, more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('seen_status', 'sent', 'delivery_date', '2026-12-01', 'items', items) || more
$$;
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
create function pg_temp.save(action text, reference text, seen int, contents jsonb, price jsonb default null) returns text language sql as $$
  select format('select public.save_office_order($who, ''test'', %L, ''00000000-0000-4000-b000-00000000000a'', %L, %s, %L, %L)', action, reference, seen, contents, price)
$$;
create function pg_temp.confirm(reference text, seen int) returns text language sql as $$
  select format('select public.confirm_order($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, %s)', reference, seen)
$$;
create function pg_temp.undo(reference text) returns text language sql as $$
  select format('select public.undo_confirm($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L)', reference)
$$;
create function pg_temp.ordered(reference text) returns public.orders language sql as $$
  select * from public.orders o where o.business_id = '00000000-0000-4000-b000-00000000000a' and o.reference = ordered.reference
$$;

-- Who may not
select pg_temp.refused(who || ' changes a line', 'not_allowed', person, pg_temp.save('edit_line', '1001', 1, pg_temp.contents('[]'))) from (values ('a chef', '2'), ('a driver', '3'), ('removed', '4'), ('office B', '5')) as t(who, person);
select pg_temp.refused(who || ' invoices', 'not_allowed', person, pg_temp.confirm('1001', 1)) from (values ('a chef', '2'), ('a driver', '3'), ('removed', '4'), ('office B', '5')) as t(who, person);
select pg_temp.refused(who || ' undoes', 'not_allowed', person, pg_temp.undo('1001')) from (values ('a chef', '2'), ('office B', '5')) as t(who, person);
select pg_temp.refused('a chef sets the times', 'not_allowed', '2', $q$select public.save_delivery_times($who, 'test', '00000000-0000-4000-b000-00000000000a', '{}')$q$);
select pg_temp.refused('an action it does not know', 'not_allowed', '1', pg_temp.save('delete_order', '1001', 1, pg_temp.contents('[]')));

-- Pricing a request, and keeping a price only where there is none
select pg_temp.run('1', pg_temp.save('edit_line', '1001', 1, pg_temp.contents(jsonb_build_array(pg_temp.line('a1', null, 2000, 100), pg_temp.line(null, '12', 1000, 350)))));
select pg_temp.expect('the request has its price', (select unit_price_cents from public.order_items where id = '00000000-0000-4000-6000-000000000012'), 350);
select pg_temp.expect('a line keeps its name', (select name_en from public.order_items where id = '00000000-0000-4000-6000-000000000011'), 'Milk');
select pg_temp.expect('it went up', (pg_temp.ordered('1001')).revision, 2);
select pg_temp.refused('an older version', 'stale', '1', pg_temp.save('edit_line', '1001', 1, pg_temp.contents('[]')));
select pg_temp.refused('another status than it was read in', 'stale', '1', pg_temp.save('edit_line', '1001', 2, pg_temp.contents('[]', '{"seen_status":"confirmed"}')));

-- A substitute, with a price kept for the client
select pg_temp.run('1', pg_temp.save('add_line', '1001', 2, pg_temp.contents(jsonb_build_array(
  pg_temp.line('a1', null, 0, 100, '{"original_quantity":2000,"removal_reason":"substitution","changed_at":"2026-11-26T09:00:00Z"}'),
  pg_temp.line(null, '12', 1000, 350),
  pg_temp.line('a2', null, 2000, 120, '{"added_at":"2026-11-26T09:00:00Z","substitutes":"00000000-0000-4000-7000-0000000000a1"}'))),
  '{"product_id":"00000000-0000-4000-7000-0000000000a2","price_cents":120}'));
select pg_temp.expect('what it replaces', (select substitutes from public.order_items where order_id = '00000000-0000-4000-f000-000000000001' and product_id = '00000000-0000-4000-7000-0000000000a2'), '00000000-0000-4000-6000-000000000011'::uuid);
select pg_temp.expect('what was asked for', (select original_quantity from public.order_items where id = '00000000-0000-4000-6000-000000000011'), 2000);
select pg_temp.expect('the new price is kept', (select price_cents from public.price_list_items where product_id = '00000000-0000-4000-7000-0000000000a2'), 120);
select pg_temp.run('1', pg_temp.save('edit_line', '1001', 3, pg_temp.contents(jsonb_build_array(pg_temp.line('a1', null, 0, 100, '{"original_quantity":2000,"removal_reason":"substitution","changed_at":"2026-11-26T09:00:00Z"}'), pg_temp.line(null, '12', 1000, 350), pg_temp.line('a2', null, 3000, 120, '{"added_at":"2026-11-26T09:00:00Z","substitutes":"00000000-0000-4000-7000-0000000000a1"}'))), '{"product_id":"00000000-0000-4000-7000-0000000000a1","price_cents":1}'));
select pg_temp.expect('a price already there never changes', (select price_cents from public.price_list_items where product_id = '00000000-0000-4000-7000-0000000000a1'), 100);
select pg_temp.refused('another order''s request', 'not_allowed', '1', pg_temp.save('edit_line', '1001', 4, pg_temp.contents(jsonb_build_array(pg_temp.line(null, '22', 9000, 1)))));
select pg_temp.expect('it is as it was', (select quantity from public.order_items where id = '00000000-0000-4000-6000-000000000022'), 1000);

-- Moving the day, and answering the kitchen
select pg_temp.run('1', pg_temp.save('move_delivery', '1002', 1, pg_temp.contents('[]', '{"delivery_date":"2026-12-03","moved_from":"2026-12-01","moved_at":"2026-11-26T09:00:00Z"}')));
select pg_temp.expect('the day asked for is kept', (pg_temp.ordered('1002')).moved_from, '2026-12-01'::date);
select pg_temp.expect('its lines stay', (select count(*) from public.order_items where order_id = '00000000-0000-4000-f000-000000000002'), 2::bigint);
update public.orders set cancel_request = '{"at":"2026-11-26T09:00:00Z","by":"Chef"}', revision = 3 where id = '00000000-0000-4000-f000-000000000002';
select pg_temp.refused('invoicing while the kitchen asks to cancel', 'not_invoiceable', '1', pg_temp.confirm('1002', 3));
select pg_temp.run('1', pg_temp.save('cancel_order', '1002', 3, pg_temp.contents('[]', '{"delivery_date":"2026-12-03","moved_from":"2026-12-01","moved_at":"2026-11-26T09:00:00Z","cancel_request":{"at":"2026-11-26T09:00:00Z","by":"Chef"}}')));
select pg_temp.expect('it is canceled', (pg_temp.ordered('1002')).status, 'canceled');
select pg_temp.refused('changing a canceled order', 'closed', '1', pg_temp.save('edit_line', '1002', 4, pg_temp.contents('[]', '{"seen_status":"canceled"}')));
select pg_temp.refused('invoicing a canceled order', 'closed', '1', pg_temp.confirm('1002', 4));

-- Invoicing and undoing
select pg_temp.refused('an order with no price at all', 'not_invoiceable', '1', pg_temp.confirm('1003', 1));
select pg_temp.refused('invoicing an older version', 'stale', '1', pg_temp.confirm('1004', 9));
select pg_temp.run('1', pg_temp.confirm('1004', 1));
select pg_temp.run('1', pg_temp.confirm('1004', 1));
select pg_temp.expect('it is invoiced once', (select count(*) from public.order_confirmations where order_id = '00000000-0000-4000-f000-000000000004'), 1::bigint);
select pg_temp.refused('a chef''s screen is too late', 'closed', '2', $q$select public.save_chef_order($who, 'test', 'change_order', gen_random_uuid(), 1, '{"location_id":"00000000-0000-4000-d000-0000000000a1","reference":"1004","revision":2,"delivery_date":"2026-12-01","note":"","items":[]}')$q$);
select pg_temp.run('1', pg_temp.undo('1004'));
select pg_temp.run('1', pg_temp.undo('1004'));
select pg_temp.expect('it is taken back', (pg_temp.ordered('1004')).status, 'sent');
select pg_temp.expect('and says so', (select count(*) from public.order_confirmations where order_id = '00000000-0000-4000-f000-000000000004' and undone_at is not null), 1::bigint);
select pg_temp.run('1', pg_temp.confirm('1004', 1));
update public.orders set confirmed_at = now() - interval '121 seconds', undo_until = now() - interval '1 second' where reference = '1004' and business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.refused('undoing after the wait', 'undo_expired', '1', pg_temp.undo('1004'));

-- Once its invoice is issued
insert into public.invoices (business_id, client_id, location_id, order_id, number, date, bill_to, ship_to, total_cents)
  values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-f000-000000000004', '1', '2026-12-01', '{}', '{}', 200);
update public.orders set confirmed_at = now() where reference = '1004' and business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.refused('undoing', 'undo_expired', '1', pg_temp.undo('1004'));
select pg_temp.refused('changing a line', 'invoiced', '1', pg_temp.save('edit_line', '1004', 1, pg_temp.contents('[]', '{"seen_status":"confirmed"}')));

-- The setting, and who may call any of this
select pg_temp.run('1', $q$select public.save_delivery_times($who, 'test', '00000000-0000-4000-b000-00000000000a', '{"exact":{}}')$q$);
select pg_temp.expect('the times', (select delivery_times from public.businesses where id = '00000000-0000-4000-b000-00000000000a'), '{"exact":{}}'::jsonb);
select pg_temp.expect('the other business keeps its own', (select delivery_times from public.businesses where id = '00000000-0000-4000-b000-00000000000b'), null::jsonb);
do $$ declare who text; name text; begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach name in array array['public.save_office_order(uuid, text, text, uuid, text, int, jsonb, jsonb)', 'public.confirm_order(uuid, text, uuid, text, int)', 'public.undo_confirm(uuid, text, uuid, text, timestamptz)', 'public.save_delivery_times(uuid, text, uuid, jsonb)', 'private.can(uuid, uuid, text)', 'private.require(uuid, uuid, text)'] loop
      if has_function_privilege(who, name, 'execute') then raise exception 'FAILED: % may call %', who, name; end if;
    end loop;
  end loop;
end $$;

select 'save_office_order: all passed' as result;
rollback;
