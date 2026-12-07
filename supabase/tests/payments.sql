-- Payments, the ledger (payments-spec.md, sections 4 and 5): recording, applying, credit, reversing,
-- a void and a smaller revision returning money to credit, the opening balance (set once), receipts,
-- what customers see of their balance, who reads what, and that nothing about money is ever changed. Invented data, undone at the end.
--   npx supabase db query --remote -f supabase/tests/payments.sql
-- Two people applying at the same instant cannot be run from one session: the row locks in
-- private.apply_rows are what keep them apart; here the second of two applications is refused.
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 5) n;
insert into public.businesses (id, name, time_zone) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A', 'America/New_York'), ('00000000-0000-4000-b000-00000000000b', 'Business B', 'America/New_York');
insert into public.business_settings (business_id, next_invoice_number) values
  ('00000000-0000-4000-b000-00000000000a', 56), ('00000000-0000-4000-b000-00000000000b', 1);
insert into public.clients (id, business_id, name) values
  ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1'),
  ('00000000-0000-4000-c000-0000000000a2', '00000000-0000-4000-b000-00000000000a', 'A2');
insert into public.locations (id, business_id, client_id, name) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen'),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Cafe');
-- 1 office A (Administrador), 2 customer, 3 driver, 4 billing A (Facturación), 5 office B.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@test.invalid'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Chef', '2@test.invalid'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), null, false, 'Driver', '3@test.invalid'),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'billing'), null, false, 'Billing', '4@test.invalid'),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '5@test.invalid');
insert into public.categories (id, business_id, name_en, name_es) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Dairy', 'Lácteos');
insert into public.products (id, business_id, category_id, name_en, name_es) values
  ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'Milk', 'Leche');
-- Orders 1001 to 1006, delivered Oct 1 to 6, n cases of milk at $1.00, each with its issued invoice 5n
-- (1005 at the Cafe): $1.00, $2.00 ... $6.00.
insert into public.orders (id, business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, delivery_date, status, confirmed_at)
  select ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1',
    case when n = 5 then '00000000-0000-4000-d000-0000000000a2' else '00000000-0000-4000-d000-0000000000a1' end::uuid,
    '100' || n, '00000000-0000-4000-e000-000000000002', 'Chef', '2@test.invalid', ('2026-10-0' || n)::date, 'confirmed', now()
  from generate_series(1, 6) n;
insert into public.order_items (id, business_id, order_id, location_id, position, product_id, name_en, name_es, quantity, unit_price_cents)
  select ('00000000-0000-4000-6000-0000000000' || n || '1')::uuid, '00000000-0000-4000-b000-00000000000a', o.id, o.location_id, 0, '00000000-0000-4000-7000-0000000000a1', 'Milk', 'Leche', n * 1000, 100
  from generate_series(1, 6) n join public.orders o on o.id = ('00000000-0000-4000-f000-00000000000' || n)::uuid;
insert into public.invoices (id, business_id, client_id, location_id, order_id, number, date, bill_to, ship_to, total_cents)
  select ('00000000-0000-4000-5000-00000000000' || n)::uuid, o.business_id, o.client_id, o.location_id, o.id, '5' || n, o.delivery_date, '{}', '{}', n * 100
  from generate_series(1, 6) n join public.orders o on o.id = ('00000000-0000-4000-f000-00000000000' || n)::uuid;
select private.write_invoice_lines(('00000000-0000-4000-5000-00000000000' || n)::uuid, ('00000000-0000-4000-f000-00000000000' || n)::uuid, 'en') from generate_series(1, 6) n;
insert into public.order_confirmations (business_id, order_id, confirmed_by, invoice_id)
  select o.business_id, o.id, '00000000-0000-4000-e000-000000000001', ('00000000-0000-4000-5000-00000000000' || n)::uuid
  from generate_series(1, 6) n join public.orders o on o.id = ('00000000-0000-4000-f000-00000000000' || n)::uuid;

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
  raise exception 'FAILED %: allowed, wanted %', what, wanted;
end $$;
create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.as_person(person text, statement text) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  execute statement into result;
  reset role;
  return result;
end $$;
grant execute on function pg_temp.expect(text, anyelement, anyelement) to authenticated;
-- The invoice numbered 5n, and its status as owed.
create function pg_temp.inv(n int) returns uuid language sql as $$ select ('00000000-0000-4000-5000-00000000000' || n)::uuid $$;
create function pg_temp.state(n int) returns text language sql as $$
  select status || ' ' || paid_cents || ' ' || owed_cents from public.invoice_balances where id = pg_temp.inv(n)
$$;
create function pg_temp.pay(amount int, lines jsonb, request text, received date default '2026-11-30', client text default 'a1', method text default 'check') returns text language sql as $$
  select format('select public.record_payment($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, %L, %s, %L, ''1234'', null, null, %L, %L)',
    '00000000-0000-4000-c000-0000000000' || client, received, amount, method, lines, ('00000000-0000-4000-9000-00000000000' || request)::uuid)
$$;
create function pg_temp.on(n int, amount int) returns jsonb language sql as $$ select jsonb_build_object('invoice', pg_temp.inv(n), 'amount', amount) $$;
create function pg_temp.payment(request text) returns uuid language sql as $$
  select id from public.payments where request_id = ('00000000-0000-4000-9000-00000000000' || request)::uuid
$$;
create function pg_temp.credit() returns bigint language sql as $$
  select credit_cents from public.client_balances where client_id = '00000000-0000-4000-c000-0000000000a1' and location_id is null
$$;

-- What is owed, before any payment
select pg_temp.expect('every invoice is unpaid', (select string_agg(pg_temp.state(n), ',' order by n) from generate_series(1, 6) n),
  'unpaid 0 100,unpaid 0 200,unpaid 0 300,unpaid 0 400,unpaid 0 500,unpaid 0 600');
select pg_temp.expect('due 30 days after its date', (select due_on from public.invoice_balances where id = pg_temp.inv(1)), '2026-10-31'::date);
select pg_temp.expect('overdue in days, where the business is',
  (select days_overdue from public.invoice_balances where id = pg_temp.inv(1)), (now() at time zone 'America/New_York')::date - '2026-10-31'::date);
insert into public.client_settings (client_id, business_id, payments) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '{"terms": 7}');
select pg_temp.expect('the client''s own terms move the due date', (select due_on from public.invoice_balances where id = pg_temp.inv(1)), '2026-10-08'::date);
update public.client_settings set payments = '{"terms": 13}' where client_id = '00000000-0000-4000-c000-0000000000a1';
select pg_temp.expect('terms that are not a choice read as the business''s', (select due_on from public.invoice_balances where id = pg_temp.inv(1)), '2026-10-31'::date);
select pg_temp.expect('the client owes $21.00, at two locations',
  (select string_agg(coalesce(location_id::text, 'all') || ':' || owed_cents, ',' order by location_id nulls first) from public.client_balances where client_id = '00000000-0000-4000-c000-0000000000a1'),
  'all:2100,00000000-0000-4000-d000-0000000000a1:1600,00000000-0000-4000-d000-0000000000a2:500');
select pg_temp.expect('statements start at 1001', (select next_statement_number from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000a'), 1001::bigint);

-- Who may record
select pg_temp.refused('a customer', 'not_allowed', '2', pg_temp.pay(100, jsonb_build_array(pg_temp.on(1, 100)), '1'));
select pg_temp.refused('a driver', 'not_allowed', '3', pg_temp.pay(100, jsonb_build_array(pg_temp.on(1, 100)), '1'));
select pg_temp.refused('another business', 'not_allowed', '5', pg_temp.pay(100, jsonb_build_array(pg_temp.on(1, 100)), '1'));
select pg_temp.refused('another client''s invoice', 'not_allowed', '1', pg_temp.pay(100, jsonb_build_array(pg_temp.on(1, 100)), '1', client => 'a2'));
select pg_temp.refused('a day still to come', 'invalid', '1', pg_temp.pay(100, '[]', '1', received => '2030-01-01'));
select pg_temp.refused('the opening balance by hand', 'invalid', '1', pg_temp.pay(100, '[]', '1', method => 'opening_balance'));
select pg_temp.refused('applying more than was paid', 'invalid', '1', pg_temp.pay(100, jsonb_build_array(pg_temp.on(1, 100), pg_temp.on(2, 1)), '1'));
select pg_temp.refused('paying an invoice more than it owes', 'stale', '1', pg_temp.pay(500, jsonb_build_array(pg_temp.on(1, 101)), '1'));
select pg_temp.refused('naming an invoice twice past what it owes', 'stale', '1', pg_temp.pay(500, jsonb_build_array(pg_temp.on(1, 60), pg_temp.on(1, 60)), '1'));
select pg_temp.expect('nothing was recorded by the refusals', (select count(*) from public.payments where business_id = '00000000-0000-4000-b000-00000000000a'), 0::bigint);

-- A check for $3.50 against 51, 52 and part of 53, by Facturación
select pg_temp.run('4', pg_temp.pay(350, jsonb_build_array(pg_temp.on(1, 100), pg_temp.on(2, 200), pg_temp.on(3, 50)), '1'));
select pg_temp.expect('paid, paid, partly paid', (select string_agg(pg_temp.state(n), ',' order by n) from generate_series(1, 3) n), 'paid 100 0,paid 200 0,partly_paid 50 250');
select pg_temp.expect('a paid invoice is not overdue', (select days_overdue from public.invoice_balances where id = pg_temp.inv(1)), 0);
select pg_temp.run('4', pg_temp.pay(350, jsonb_build_array(pg_temp.on(1, 100), pg_temp.on(2, 200), pg_temp.on(3, 50)), '1'));
select pg_temp.expect('a retry records nothing new', (select count(*)::text || ' ' || (select count(*) from public.payment_applications where business_id = '00000000-0000-4000-b000-00000000000a') from public.payments where business_id = '00000000-0000-4000-b000-00000000000a'), '1 3');
select pg_temp.expect('logged', (select string_agg(action, ',') from public.audit_log where business_id = '00000000-0000-4000-b000-00000000000a' and action = 'record_payment'), 'record_payment');

-- $5.00 against 53's last $2.50: the rest is credit
select pg_temp.run('1', pg_temp.pay(500, jsonb_build_array(pg_temp.on(3, 250)), '2'));
select pg_temp.expect('53 is paid', pg_temp.state(3), 'paid 300 0');
select pg_temp.expect('$2.50 is credit on the client', pg_temp.credit(), 250::bigint);

-- Credit applied to 54
create function pg_temp.apply(request text, lines jsonb) returns text language sql as $$
  select format('select public.apply_payment($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', %L, %L)',
    lines, ('00000000-0000-4000-9000-00000000000' || request)::uuid)
$$;
select pg_temp.run('1', pg_temp.apply('3', jsonb_build_array(jsonb_build_object('payment', pg_temp.payment('2'), 'invoice', pg_temp.inv(4), 'amount', 250))));
select pg_temp.run('1', pg_temp.apply('3', jsonb_build_array(jsonb_build_object('payment', pg_temp.payment('2'), 'invoice', pg_temp.inv(4), 'amount', 250))));
select pg_temp.expect('54 partly paid by the credit, once', pg_temp.state(4), 'partly_paid 250 150');
select pg_temp.expect('no credit left', pg_temp.credit(), 0::bigint);
select pg_temp.refused('applying credit that is not there', 'stale', '1',
  pg_temp.apply('4', jsonb_build_array(jsonb_build_object('payment', pg_temp.payment('2'), 'invoice', pg_temp.inv(5), 'amount', 1))));

-- Who reads
select pg_temp.expect('the office reads payments', pg_temp.as_person('1', 'select count(*) from public.payments'), '2');
select pg_temp.expect('Facturación reads them', pg_temp.as_person('4', 'select count(*) from public.payment_applications'), '5');
select pg_temp.expect('a customer reads none', pg_temp.as_person('2', 'select count(*) from public.payments'), '0');
select pg_temp.expect('a driver reads none', pg_temp.as_person('3', 'select count(*) from public.payment_reversals'), '0');
select pg_temp.expect('another business reads none', pg_temp.as_person('5', 'select count(*) from public.invoice_balances'), '0');
select pg_temp.expect('the office reads what is owed', pg_temp.as_person('1', 'select sum(owed_cents) from public.invoice_balances'), '1250');
select pg_temp.expect('signed-in people write nothing',
  (select bool_or(has_function_privilege('authenticated', f, 'execute')) from unnest(array[
    'public.record_payment(uuid, text, uuid, uuid, date, bigint, text, text, text, uuid, jsonb, uuid)',
    'public.apply_payment(uuid, text, uuid, uuid, jsonb, uuid)', 'public.reverse_payment(uuid, text, uuid, uuid, text, text)',
    'public.reverse_application(uuid, text, uuid, uuid, text)', 'public.set_opening_balance(uuid, text, uuid, date, uuid[], uuid)']) f), false);
select pg_temp.expect('nor insert into the ledger', has_table_privilege('authenticated', 'public.payments', 'insert'), false);

-- Nothing about money is changed
do $$ begin
  update public.payments set amount_cents = 1 where request_id = '00000000-0000-4000-9000-000000000001';
  raise exception 'FAILED: a payment was changed';
exception when raise_exception then if sqlerrm <> 'money_locked' then raise; end if;
end $$;
do $$ begin
  delete from public.payment_applications;
  raise exception 'FAILED: an application was deleted';
exception when raise_exception then if sqlerrm <> 'money_locked' then raise; end if;
end $$;

-- The $3.50 check bounced: its applications go, it stays struck through
create function pg_temp.reverse(request text, kind text, reason text) returns text language sql as $$
  select format('select public.reverse_payment($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, %L, %L)', pg_temp.payment(request), kind, reason)
$$;
select pg_temp.refused('reversing without a reason', 'invalid', '1', pg_temp.reverse('1', 'bounced', ' '));
select pg_temp.refused('a customer reversing', 'not_allowed', '2', pg_temp.reverse('1', 'bounced', 'Returned by the bank'));
select pg_temp.run('1', pg_temp.reverse('1', 'bounced', 'Returned by the bank'));
select pg_temp.run('1', pg_temp.reverse('1', 'bounced', 'Asked again'));
select pg_temp.expect('51 and 52 unpaid again, 53 keeps the other payment', (select string_agg(pg_temp.state(n), ',' order by n) from generate_series(1, 3) n),
  'unpaid 0 100,unpaid 0 200,partly_paid 250 50');
select pg_temp.expect('the payment is reversed once, counts for nothing',
  (select reversed || ' ' || reversed_reason || ' ' || credit_cents from public.payment_balances where id = pg_temp.payment('1')), 'true Returned by the bank 0');
select pg_temp.expect('one row per application and one for the payment', (select count(*) from public.payment_reversals where business_id = '00000000-0000-4000-b000-00000000000a'), 4::bigint);

-- Moving an application: it becomes credit
select pg_temp.run('1', format('select public.reverse_application($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, ''Wrong invoice'')',
  (select id from public.payment_applications where invoice_id = pg_temp.inv(3) and payment_id = pg_temp.payment('2'))));
select pg_temp.expect('53 owes again, the credit is back', pg_temp.state(3) || ' ' || pg_temp.credit(), 'unpaid 0 300 250');
select pg_temp.run('1', pg_temp.apply('5', jsonb_build_array(jsonb_build_object('payment', pg_temp.payment('2'), 'invoice', pg_temp.inv(3), 'amount', 250))));

-- A void returns what was paid on it to credit
select pg_temp.run('1', format('select public.correct_invoice($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''1004'', %s, ''Wrong price'', ''void_and_replace'')',
  (select revision from public.orders where id = '00000000-0000-4000-f000-000000000004')));
select pg_temp.expect('54 is void and no longer owes', (select count(*) from public.invoice_balances where id = pg_temp.inv(4)), 0::bigint);
select pg_temp.expect('its $2.50 is credit again', pg_temp.credit(), 250::bigint);
select pg_temp.expect('recorded as a void, with why', (select kind || ' ' || reason from public.payment_reversals where kind = 'void'), 'void Wrong price');

-- A revision below what was paid returns the excess
select pg_temp.run('1', pg_temp.pay(600, jsonb_build_array(pg_temp.on(6, 600)), '6'));
update public.order_items set quantity = 2000 where order_id = '00000000-0000-4000-f000-000000000006';
select private.revise_invoice(pg_temp.inv(6), '00000000-0000-4000-f000-000000000006', '00000000-0000-4000-e000-000000000001', 'Short four cases');
select pg_temp.expect('56 is $2.00 now, paid', pg_temp.state(6), 'paid 200 0');
select pg_temp.expect('the $4.00 over is credit', pg_temp.credit(), 650::bigint);
select pg_temp.expect('recorded as the revision', (select amount_cents || ' ' || reason from public.payment_reversals where kind = 'revision'), '400 Short four cases');

-- The opening balance: 55 settled before Oct 6, 51 named as still open
create function pg_temp.opening(as_of date, invoices uuid[], request text) returns text language sql as $$
  select format('select public.set_opening_balance($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, %L, %L)', as_of, invoices, ('00000000-0000-4000-9000-00000000000' || request)::uuid)
$$;
select pg_temp.refused('an invoice not before the date', 'not_allowed', '1', pg_temp.opening('2026-10-06', array[pg_temp.inv(6)], '7'));
select pg_temp.refused('a customer setting it', 'not_allowed', '2', pg_temp.opening('2026-10-06', array[pg_temp.inv(5)], '7'));
select pg_temp.run('1', pg_temp.opening('2026-10-06', array[pg_temp.inv(5)], '7'));
select pg_temp.run('1', pg_temp.opening('2026-10-06', array[pg_temp.inv(5)], '7'));
select pg_temp.expect('55 settled, 51 still owed', pg_temp.state(5) || ', ' || pg_temp.state(1), 'paid 500 0, unpaid 0 100');
select pg_temp.expect('one opening payment, once', (select count(*) || ' ' || sum(amount_cents) from public.payments where method = 'opening_balance'), '1 500');
select pg_temp.expect('the business knows it is set', (select opening_balance ->> 'as_of' from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000a'), '2026-10-06');

-- More filters, Payment: orders by what their issued invoice still owes (54 is void: never listed)
create function pg_temp.found(payment text) returns text language sql as $$
  select pg_temp.as_person('1', format($q$select string_agg(reference, ',' order by reference) from public.search_orders('00000000-0000-4000-b000-00000000000a', p_payment => %L::text[], p_sort => 'reference', p_descending => false)$q$, payment))
$$;
select pg_temp.expect('paid', pg_temp.found('{paid}'), '1005,1006');
select pg_temp.expect('partly paid', pg_temp.found('{partly_paid}'), '1003');
select pg_temp.expect('unpaid', pg_temp.found('{unpaid}'), '1001,1002');
select pg_temp.expect('owed, either way', pg_temp.found('{unpaid,partly_paid}'), '1001,1002,1003');
select pg_temp.expect('overdue', pg_temp.found('{overdue}'), '1001,1002,1003');
select pg_temp.expect('none asked: every order', pg_temp.found('{}'), '1001,1002,1003,1004,1005,1006');

-- The permission is in the one list, and the ready-made roles hold it
select pg_temp.expect('payments.manage is a permission', private.permission_ok('payments.manage'), true);
select pg_temp.expect('Administrador and Facturación hold it, no one else',
  (select string_agg(ready, ',' order by ready) from public.roles where business_id = '00000000-0000-4000-b000-00000000000a' and 'payments.manage' = any (permissions)), 'admin,billing');

-- Business → Payments: terms move the due dates of invoices still owed; statement settings kept under statements
create function pg_temp.settings(changes jsonb) returns text language sql as $$
  select format('select public.save_business_settings($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, ''{}'')', changes)
$$;
select pg_temp.run('1', pg_temp.settings('{"payments.terms": 15, "statements.day": "off", "statements.copyTo": {"business": true, "accountant": true, "people": []}, "accountant.email": "cpa@test.invalid"}'));
select pg_temp.expect('15 days: 51 due Oct 16', (select due_on from public.invoice_balances where id = pg_temp.inv(1)), '2026-10-16'::date);
select pg_temp.expect('kept as terms, the statement day under statements',
  (select (payments ->> 'terms') || ' ' || (payments -> 'statements' ->> 'day') || ' ' || (accountant ->> 'email') from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000a'),
  '15 off cpa@test.invalid');
select pg_temp.run('1', pg_temp.settings('{"statements.sending": "automatic", "accountant.email": null}'));
select pg_temp.expect('one statement setting leaves the others; null clears the accountant',
  (select (payments -> 'statements' ->> 'day') || ' ' || (payments -> 'statements' ->> 'sending') || ' ' || coalesce(accountant ->> 'email', 'none') from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000a'),
  'off automatic none');
select pg_temp.refused('billing changing the business''s settings', 'not_allowed', '4', pg_temp.settings('{"payments.terms": 30}'));
select pg_temp.refused('a setting not known', 'invalid', '1', pg_temp.settings('{"payments.discount": 5}'));

-- A client's own terms: by whoever keeps clients or payments; null puts the business's back
create function pg_temp.client_payments(changes jsonb) returns text language sql as $$
  select format('select public.save_client_payments($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', %L)', changes)
$$;
select pg_temp.run('4', pg_temp.client_payments('{"terms": 7}'));
select pg_temp.expect('the client''s 7 days: 51 due Oct 8', (select due_on from public.invoice_balances where id = pg_temp.inv(1)), '2026-10-08'::date);
select pg_temp.refused('terms not offered', 'invalid', '1', pg_temp.client_payments('{"terms": 10}'));
select pg_temp.refused('a key not known', 'invalid', '1', pg_temp.client_payments('{"discount": 5}'));
select pg_temp.refused('a driver', 'not_allowed', '3', pg_temp.client_payments('{"terms": 0}'));
select pg_temp.refused('another business''s office', 'not_allowed', '5', pg_temp.client_payments('{"terms": 0}'));
select pg_temp.run('1', pg_temp.client_payments('{"terms": null, "receipts": false}'));
select pg_temp.expect('back to the business''s 15 days, receipts off',
  (select (select due_on from public.invoice_balances where id = pg_temp.inv(1))::text || ' ' || (payments::text) from public.client_settings where client_id = '00000000-0000-4000-c000-0000000000a1'),
  '2026-10-16 {"receipts": false}');

-- Billing contacts: the whole list; one left out is kept, inactive
create function pg_temp.contacts(list jsonb) returns text language sql as $$
  select format('select public.save_billing_contacts($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', %L)::text', list)
$$;
select pg_temp.run('4', pg_temp.contacts('[{"email": "ap@test.invalid", "receivesStatements": true, "receivesReceipts": true}, {"name": "Ana", "email": "ana@test.invalid", "receivesStatements": false, "receivesReceipts": true}]'));
select pg_temp.expect('two contacts', (select count(*) from public.client_billing_contacts where client_id = '00000000-0000-4000-c000-0000000000a1' and active), 2::bigint);
select pg_temp.run('1', pg_temp.contacts(jsonb_build_array(
  jsonb_build_object('id', (select id from public.client_billing_contacts where email = 'ana@test.invalid'), 'name', 'Ana P', 'email', 'ana@test.invalid', 'receivesStatements', true, 'receivesReceipts', false),
  jsonb_build_object('email', 'ar@test.invalid', 'receivesStatements', true, 'receivesReceipts', false))));
select pg_temp.expect('Ana changed, AR added, AP kept inactive',
  (select string_agg(coalesce(name, '-') || ' ' || email || ' ' || active || ' ' || receives_statements || ' ' || receives_receipts, ', ' order by email) from public.client_billing_contacts where client_id = '00000000-0000-4000-c000-0000000000a1'),
  'Ana P ana@test.invalid true true false, - ap@test.invalid false true true, - ar@test.invalid true true false');
select pg_temp.refused('the same email twice', 'invalid', '1', pg_temp.contacts('[{"email": "x@test.invalid", "receivesStatements": true, "receivesReceipts": true}, {"email": "x@test.invalid", "receivesStatements": true, "receivesReceipts": true}]'));
select pg_temp.refused('a contact no longer the client''s', 'stale', '1', pg_temp.contacts(jsonb_build_array(
  jsonb_build_object('id', (select id from public.client_billing_contacts where email = 'ap@test.invalid'), 'email', 'ap@test.invalid', 'receivesStatements', true, 'receivesReceipts', true))));
select pg_temp.refused('a customer', 'not_allowed', '2', pg_temp.contacts('[]'));
select pg_temp.refused('a driver', 'not_allowed', '3', pg_temp.contacts('[]'));
select pg_temp.expect('the change is in the audit log', (select count(*) from public.audit_log where action = 'change_billing_contacts' and business_id = '00000000-0000-4000-b000-00000000000a'), 2::bigint);
select pg_temp.expect('a customer reads no billing contacts', pg_temp.as_person('2', 'select count(*)::text from public.client_billing_contacts'), '0');
select pg_temp.expect('the office reads them', pg_temp.as_person('1', 'select count(*)::text from public.client_billing_contacts where active'), '2');

-- Statements: prepared once a day per client, frozen, sent once to each address, never changed once sent
create function pg_temp.prepare(client text, location text, as_of text, replaces text, request text) returns text language sql as $$
  select format('select public.prepare_statement($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, %L, %L, %L, %L)::text',
    client, location, as_of, replaces, request)
$$;
create function pg_temp.send(statement uuid, recipients text[], request text) returns text language sql as $$
  select format('select public.request_statement_send($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, %L, %L)::text', statement, recipients, request)
$$;
create function pg_temp.st(number bigint) returns uuid language sql as $$
  select id from public.statements where business_id = '00000000-0000-4000-b000-00000000000a' and number = st.number
$$;
create function pg_temp.owed_a1() returns bigint language sql as $$
  select coalesce(sum(owed_cents), 0) from public.invoice_balances where client_id = '00000000-0000-4000-c000-0000000000a1' and owed_cents > 0
$$;

select pg_temp.expect('the first is S-1001',
  pg_temp.run('4', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, null, null, '00000000-0000-4000-9000-0000000000f1'))::jsonb ->> 'number', '1001');
select pg_temp.expect('it freezes every invoice still owed, with what each owes',
  (select count(*)::text || ' ' || sum(owed_cents) from public.statement_invoices where statement_id = pg_temp.st(1001)),
  (select count(*)::text || ' ' || sum(owed_cents) from public.invoice_balances where client_id = '00000000-0000-4000-c000-0000000000a1' and owed_cents > 0));
select pg_temp.expect('its total and the client''s credit are kept',
  (select total_cents = pg_temp.owed_a1() and credit_cents = (select coalesce(sum(credit_cents), 0) from public.payment_balances where client_id = '00000000-0000-4000-c000-0000000000a1') from public.statements where id = pg_temp.st(1001)), true);
select pg_temp.run('4', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, null, null, '00000000-0000-4000-9000-0000000000f1'));
select pg_temp.run('1', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, null, null, '00000000-0000-4000-9000-0000000000f2'));
select pg_temp.expect('a retry, or asking again the same day, prepares nothing new',
  (select count(*) from public.statements where business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);
select pg_temp.expect('nothing owed, no statement',
  pg_temp.run('1', pg_temp.prepare('00000000-0000-4000-c000-0000000000a2', null, null, null, '00000000-0000-4000-9000-0000000000f3')), '{"statement": null}');
select pg_temp.refused('a day still to come', 'invalid', '1', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, '2099-01-01', null, '00000000-0000-4000-9000-0000000000f4'));
select pg_temp.refused('another client''s location', 'invalid', '1', pg_temp.prepare('00000000-0000-4000-c000-0000000000a2', '00000000-0000-4000-d000-0000000000a1', null, null, '00000000-0000-4000-9000-0000000000f4'));
select pg_temp.refused('a driver', 'not_allowed', '3', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, null, null, '00000000-0000-4000-9000-0000000000f4'));
select pg_temp.refused('a customer', 'not_allowed', '2', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, null, null, '00000000-0000-4000-9000-0000000000f4'));
select pg_temp.refused('another business''s office', 'not_allowed', '5', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, null, null, '00000000-0000-4000-9000-0000000000f4'));

select pg_temp.run('1', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, null, pg_temp.st(1001)::text, '00000000-0000-4000-9000-0000000000f5'));
select pg_temp.expect('prepared again: the draft dropped, S-1002 replaces it',
  (select string_agg(number || ' ' || status || ' ' || coalesce((replaces = pg_temp.st(1001))::text, '-'), ', ' order by number) from public.statements where business_id = '00000000-0000-4000-b000-00000000000a'),
  '1001 canceled -, 1002 draft true');
select pg_temp.refused('preparing again one already dropped', 'stale', '1', pg_temp.prepare('00000000-0000-4000-c000-0000000000a1', null, null, pg_temp.st(1001)::text, '00000000-0000-4000-9000-0000000000f6'));

select pg_temp.refused('sending before its files are built', 'stale', '4', pg_temp.send(pg_temp.st(1002), null, '00000000-0000-4000-9000-0000000000f7'));
select set_config('test.s1002', pg_temp.st(1002)::text, true);
grant execute on function pg_temp.expect(text, anyelement, anyelement) to service_role;
set local role service_role;
select public.keep_statement_files(current_setting('test.s1002')::uuid, 'a/s/statement.pdf', 'a/s/statement.csv', null);
reset role;
select pg_temp.expect('a send to the contacts who get statements',
  pg_temp.run('4', pg_temp.send(pg_temp.st(1002), null, '00000000-0000-4000-9000-0000000000f7')), '{"round": 1}');
select pg_temp.expect('Ana and AR, waiting; AP is inactive',
  (select string_agg(email || ' ' || status, ', ' order by email) from public.statement_sends where statement_id = pg_temp.st(1002) and not copy),
  'ana@test.invalid waiting, ar@test.invalid waiting');
select pg_temp.run('4', pg_temp.send(pg_temp.st(1002), null, '00000000-0000-4000-9000-0000000000f7'));
select pg_temp.expect('a retry adds no one', (select count(*) from public.statement_sends where statement_id = pg_temp.st(1002) and not copy), 2::bigint);
select pg_temp.refused('another send while one waits', 'stale', '4', pg_temp.send(pg_temp.st(1002), null, '00000000-0000-4000-9000-0000000000f8'));
select pg_temp.refused('dropping one being sent', 'stale', '1', format('select public.cancel_statement($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, ''late'')::text', pg_temp.st(1002)));

set local role service_role;
create temp table claimed as select * from public.claim_statement_sends(null, 50) where statement_id = current_setting('test.s1002')::uuid and not copy;
select pg_temp.expect('a claim takes each address once', (select count(*) from public.claim_statement_sends(null, 50)), 0::bigint);
select pg_temp.expect('one reached, the round still open', public.finish_statement_send((select id from claimed where email = 'ana@test.invalid'), true, null), null::jsonb);
select public.finish_statement_send(d.id, true, null) from public.statement_sends d where d.statement_id = current_setting('test.s1002')::uuid and d.copy and d.status = 'sending';
select pg_temp.expect('one failed: settled, not sent',
  public.finish_statement_send((select id from claimed where email = 'ar@test.invalid'), false, 'bounced') ->> 'sent', 'false');
reset role;
select pg_temp.expect('still a draft, the failure kept', (select status || ' ' || (send_result -> 'failed')::text from public.statements where id = pg_temp.st(1002)), 'draft ["ar@test.invalid"]');
select pg_temp.expect('Try again keeps the round', pg_temp.run('4', pg_temp.send(pg_temp.st(1002), null, '00000000-0000-4000-9000-0000000000f9')), '{"round": 1}');
select pg_temp.expect('and sends only to the one that failed',
  (select string_agg(email || ' ' || status, ', ' order by email) from public.statement_sends where statement_id = pg_temp.st(1002) and not copy),
  'ana@test.invalid sent, ar@test.invalid waiting');
set local role service_role;
select pg_temp.expect('reached at last: sent',
  (select public.finish_statement_send(c.id, true, null) ->> 'sent' from public.claim_statement_sends(current_setting('test.s1002')::uuid, 50) c), 'true');
reset role;
select pg_temp.expect('sent to both contacts', (select status || ' ' || array_to_string(sent_to, ' ') from public.statements where id = pg_temp.st(1002)), 'sent ana@test.invalid ar@test.invalid');
select pg_temp.refused('sending again to no one named', 'invalid', '4', pg_temp.send(pg_temp.st(1002), null, '00000000-0000-4000-9000-0000000000fa'));
select pg_temp.expect('sent again to an address named: round 2',
  pg_temp.run('4', pg_temp.send(pg_temp.st(1002), array['Lemon@Test.invalid'], '00000000-0000-4000-9000-0000000000fb')), '{"round": 2}');
select pg_temp.expect('kept lowercase', (select email from public.statement_sends where statement_id = pg_temp.st(1002) and round = 2), 'lemon@test.invalid');
select pg_temp.refused('dropping a sent statement', 'stale', '1', format('select public.cancel_statement($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, ''late'')::text', pg_temp.st(1002)));
select pg_temp.expect('preparing, dropping and sending are in the audit log',
  (select string_agg(action || ' ' || n, ', ' order by action) from (select action, count(*) n from public.audit_log where entity = 'statement' and business_id = '00000000-0000-4000-b000-00000000000a' group by action) a),
  'cancel_statement 1, prepare_statement 2, send_statement 2');
select pg_temp.expect('a customer reads no statements or sends', pg_temp.as_person('2', 'select (select count(*) from public.statements) + (select count(*) from public.statement_sends) || '''''), '0');
select pg_temp.expect('the office reads them', pg_temp.as_person('1', 'select count(*)::text from public.statements'), '2');
select pg_temp.expect('another business''s office reads none', pg_temp.as_person('5', 'select count(*)::text from public.statement_sends'), '0');

-- The clock: on the statement day from 06:00, once; one statement per location when the client asks
update public.business_settings set payments = jsonb_set(coalesce(payments, '{}'), '{statements}',
  jsonb_build_object('day', least(extract(day from now() at time zone 'America/New_York')::integer, 28)))
where business_id = '00000000-0000-4000-b000-00000000000a';
update public.client_settings set payments = payments || '{"grouping": "location"}' where client_id = '00000000-0000-4000-c000-0000000000a1';
select private.prepare_due_statements();
select pg_temp.expect('one per location still owing, when the clock''s hour has come',
  (select count(*) from public.statements where business_id = '00000000-0000-4000-b000-00000000000a' and prepared_via = 'system')
    = case when extract(day from now() at time zone 'America/New_York') <= 28 and (now() at time zone 'America/New_York')::time >= time '06:00'
      then (select count(distinct location_id) from public.invoice_balances where client_id = '00000000-0000-4000-c000-0000000000a1' and owed_cents > 0) else 0 end,
  true);
select pg_temp.expect('the clock prepares a day once', private.prepare_due_statements(), 0);

-- The opening balance is set once: another request is refused, and statements wait for it (P.5)
select pg_temp.refused('setting the opening balance again', 'stale', '1', pg_temp.opening('2026-10-07', array[]::uuid[], '8'));

-- Receipts (P.6): one per contact who receives them, after Undo; undone in time, none; reversed once sent, a correction
update public.client_billing_contacts set receives_receipts = true where email = 'ar@test.invalid';
update public.client_settings set payments = payments - 'receipts' where client_id = '00000000-0000-4000-c000-0000000000a1';
create function pg_temp.credit_payment(amount int, request text) returns text language sql as $$
  select format('select public.record_payment($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', ''2026-11-30'', %s, ''zelle'', null, null, null, ''[]'', %L)',
    amount, ('00000000-0000-4000-9000-0000000001' || request)::uuid)
$$;
create function pg_temp.receipts(request text) returns text language sql as $$
  select string_agg(r.kind || ' ' || r.email || ' ' || r.status, ', ' order by r.kind, r.email) from public.payment_receipts r
  join public.payments p on p.id = r.payment_id where p.request_id = ('00000000-0000-4000-9000-0000000001' || request)::uuid
$$;
select pg_temp.run('1', pg_temp.credit_payment(700, 'a1'));
select pg_temp.expect('a receipt to the one contact who receives them', pg_temp.receipts('a1'), 'receipt ar@test.invalid waiting');
select pg_temp.expect('due once Undo has passed', (select bool_and(due_at > now() + interval '2 minutes') from public.payment_receipts), true);
select pg_temp.expect('none for the opening balance', (select count(*) from public.payment_receipts r join public.payments p on p.id = r.payment_id where p.method = 'opening_balance'), 0::bigint);
set local role service_role;
select pg_temp.expect('none is taken before it is due', (select count(*) from public.claim_payment_receipts(50)), 0::bigint);
reset role;
select pg_temp.run('1', format('select public.reverse_payment($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, ''mistake'', ''Undone right after recording'')',
  (select id from public.payments where request_id = '00000000-0000-4000-9000-0000000001a1')));
select pg_temp.expect('undone in time: not sent, and no correction', pg_temp.receipts('a1'), 'receipt ar@test.invalid skipped');
select pg_temp.run('1', pg_temp.credit_payment(800, 'a2'));
update public.payment_receipts set due_at = now() - interval '1 second' where status = 'waiting';
set local role service_role;
create temp table taken as select * from public.claim_payment_receipts(50);
select pg_temp.expect('the receipt due is taken once', (select count(*) || ' ' || (select count(*) from public.claim_payment_receipts(50)) from taken), '1 0');
select pg_temp.expect('it says what was paid', (select public.payment_receipt_facts(id) ->> 'amountCents' || ' ' || (public.payment_receipt_facts(id) ->> 'method') from taken), '800 zelle');
select public.finish_payment_receipt(id, false, 'bounced') from taken;
reset role;
select pg_temp.expect('a failure is tried again later', pg_temp.receipts('a2'), 'receipt ar@test.invalid waiting');
update public.payment_receipts set due_at = now() - interval '1 second' where status = 'waiting';
set local role service_role;
select public.finish_payment_receipt(c.id, true, null) from public.claim_payment_receipts(50) c;
reset role;
select pg_temp.run('1', format('select public.reverse_payment($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, ''bounced'', ''Returned by the bank'')',
  (select id from public.payments where request_id = '00000000-0000-4000-9000-0000000001a2')));
select pg_temp.expect('reversed once sent: a correction', pg_temp.receipts('a2'), 'correction ar@test.invalid waiting, receipt ar@test.invalid sent');
update public.business_settings set payments = payments || '{"receipts": false}' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.run('1', pg_temp.credit_payment(900, 'a3'));
select pg_temp.expect('receipts off: none', pg_temp.receipts('a3'), null::text);
select pg_temp.expect('a customer reads no receipts', pg_temp.as_person('2', 'select count(*)::text from public.payment_receipts'), '0');
select pg_temp.expect('another business''s office reads none', pg_temp.as_person('5', 'select count(*)::text from public.payment_receipts'), '0');

-- What customers see (P.6): off unless set; only their own location; never another business's
create function pg_temp.money(person text, location text) returns text language sql as $$
  select pg_temp.as_person(person, format('select coalesce(public.location_money(%L)::text, ''none'')', '00000000-0000-4000-d000-0000000000' || location))
$$;
select pg_temp.expect('off: a customer sees none', pg_temp.money('2', 'a1'), 'none');
update public.business_settings set payments = payments || '{"customersSee": true}' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('on: the location''s owed matches its balance',
  (pg_temp.money('2', 'a1')::jsonb ->> 'owedCents')::bigint,
  (select owed_cents from public.client_balances where location_id = '00000000-0000-4000-d000-0000000000a1'));
select pg_temp.expect('each invoice by its order, never a check number', (select bool_and(not (e ? 'reference' and e ->> 'reference' = '1234')) and bool_and(e ? 'status') from jsonb_array_elements(pg_temp.money('2', 'a1')::jsonb -> 'invoices') e), true);
select pg_temp.expect('the office is not a location''s person', pg_temp.money('1', 'a1'), 'none');
select pg_temp.expect('another business sees none', pg_temp.money('5', 'a1'), 'none');
update public.client_settings set payments = payments || '{"customersSee": false}' where client_id = '00000000-0000-4000-c000-0000000000a1';
select pg_temp.expect('the client''s own setting wins', pg_temp.money('2', 'a1'), 'none');

select 'payments: all passed';
rollback;
