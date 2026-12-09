-- Credit memos: who may issue them, only on a delivered invoice, never beyond what was invoiced
-- (counting memos before), a paid invoice's excess becoming credit, void, the emails to billing
-- contacts, who reads what, and that a memo is never changed. Invented data, undone at the end.
--   npx supabase db query --remote -f supabase/tests/credit_memos.sql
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

-- Orders 1001 to 1005 delivered; 1006 only confirmed.
update public.orders set status = 'delivered', delivered_at = now() where business_id = '00000000-0000-4000-b000-00000000000a' and reference <> '1006';

create function pg_temp.item(n int) returns uuid language sql as $$ select id from public.invoice_items where invoice_id = pg_temp.inv(n) $$;
create function pg_temp.cl(n int, quantity int, reason text, price int default null) returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('item', pg_temp.item(n), 'quantity', quantity, 'reason', reason, 'price', price))
$$;
create function pg_temp.memo(n int, lines jsonb, request text) returns text language sql as $$
  select format('select public.issue_credit_memo($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, %L, ''Wet boxes'', %L)::text',
    pg_temp.inv(n), lines, md5('memo' || request)::uuid)
$$;
create function pg_temp.void(memo_number text, reason text) returns text language sql as $$
  select format('select public.void_credit_memo($who, ''portal'', ''00000000-0000-4000-b000-00000000000a'', %L, %L)::text',
    (select m.id from public.credit_memos m where m.number = memo_number and m.business_id = '00000000-0000-4000-b000-00000000000a'), reason)
$$;
create function pg_temp.notices(memo_number text) returns text language sql as $$
  select string_agg(n.kind || ' ' || n.email || ' ' || n.status, ', ' order by n.kind, n.email) from public.credit_memo_notices n
  join public.credit_memos m on m.id = n.credit_memo_id where m.number = memo_number
$$;
insert into public.client_billing_contacts (business_id, client_id, email) values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'ar@test.invalid');

-- Who may, and on what
select pg_temp.refused('a customer', 'not_allowed', '2', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'damaged')), '1'));
select pg_temp.refused('a driver', 'not_allowed', '3', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'damaged')), '1'));
select pg_temp.refused('another business', 'not_allowed', '5', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'damaged')), '1'));
select pg_temp.refused('an invoice not delivered', 'closed', '1', pg_temp.memo(6, jsonb_build_array(pg_temp.cl(6, 1000, 'damaged')), '1'));
select pg_temp.refused('a line of another invoice', 'not_allowed', '1', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(4, 1000, 'damaged')), '1'));
select pg_temp.refused('more than was invoiced', 'invalid', '1', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 4000, 'short')), '1'));
select pg_temp.refused('a line named twice', 'invalid', '1', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'short'), pg_temp.cl(3, 1000, 'damaged')), '1'));
select pg_temp.refused('a price not lower', 'invalid', '1', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'price', 100)), '1'));
select pg_temp.refused('a price with no price', 'invalid', '1', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'price')), '1'));
select pg_temp.refused('no lines', 'invalid', '1', pg_temp.memo(3, '[]', '1'));
select pg_temp.expect('nothing refused was numbered', (select next_credit_memo_number from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);

-- Issuing: Billing may; the invoice owes less; a retry issues nothing new
select pg_temp.expect('CM-1 for one damaged case',
  (pg_temp.run('4', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'damaged')), '1'))::jsonb - 'memo')::text,
  '{"number": "CM-1", "total_cents": 100, "returned_cents": 0}');
select pg_temp.expect('invoice 53 owes $2.00', pg_temp.state(3), 'unpaid 0 200');
select pg_temp.expect('a retry answers the same memo', (pg_temp.run('4', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'damaged')), '1'))::jsonb ->> 'number'), 'CM-1');
select pg_temp.expect('and issues nothing new', (select count(*) from public.credit_memos where business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);
select pg_temp.expect('from the office, by Billing', (select source || ' ' || memo from public.credit_memos where number = 'CM-1' and business_id = '00000000-0000-4000-b000-00000000000a'), 'office Wet boxes');

-- Never beyond what was invoiced, counting memos before
select pg_temp.run('1', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 2000, 'short')), '2'));
select pg_temp.expect('invoice 53 owes nothing', pg_temp.state(3), 'paid 0 0');
select pg_temp.refused('a case more', 'stale', '1', pg_temp.memo(3, jsonb_build_array(pg_temp.cl(3, 1000, 'refused')), '3'));
-- 4 cases at $1.00, priced $0.75: $1.00 back; then 4 damaged would be $4.00 more than the $3.00 left.
select pg_temp.expect('a price corrected credits the difference', (pg_temp.run('1', pg_temp.memo(4, jsonb_build_array(pg_temp.cl(4, 4000, 'price', 75)), '4'))::jsonb ->> 'total_cents'), '100');
select pg_temp.refused('more money than is left', 'stale', '1', pg_temp.memo(4, jsonb_build_array(pg_temp.cl(4, 4000, 'damaged')), '5'));
select pg_temp.expect('three damaged is all that is left', (pg_temp.run('1', pg_temp.memo(4, jsonb_build_array(pg_temp.cl(4, 3000, 'damaged')), '6'))::jsonb ->> 'total_cents'), '300');
select pg_temp.expect('invoice 54 owes nothing', pg_temp.state(4), 'paid 0 0');

-- A paid invoice: what it no longer owes is the client's credit
select pg_temp.run('1', pg_temp.pay(200, jsonb_build_array(pg_temp.on(2, 200)), '1'));
select pg_temp.expect('no credit before', pg_temp.credit(), 0::bigint);
select pg_temp.expect('$1.00 returned to credit', (pg_temp.run('1', pg_temp.memo(2, jsonb_build_array(pg_temp.cl(2, 1000, 'short')), '7'))::jsonb ->> 'returned_cents'), '100');
select pg_temp.expect('invoice 52 paid, $1.00 kept', pg_temp.state(2), 'paid 100 0');
select pg_temp.expect('the client holds $1.00 of credit', pg_temp.credit(), 100::bigint);
select pg_temp.expect('returned as a credit memo', (select kind || ' ' || reason from public.payment_reversals where kind = 'credit_memo'), 'credit_memo Credit memo CM-5');

-- Voiding: the invoice owes again; the credit stays; twice changes nothing
select pg_temp.refused('without why', 'invalid', '1', pg_temp.void('CM-1', ' '));
select pg_temp.refused('by a customer', 'not_allowed', '2', pg_temp.void('CM-1', 'Wrong'));
select pg_temp.expect('voided', (pg_temp.run('1', pg_temp.void('CM-1', 'Wrong invoice'))::jsonb ->> 'voided'), 'true');
select pg_temp.expect('a void is queued as its own event, for the office and the customer',
  (select string_agg(e.event, ',' order by e.event) from public.notification_events e join public.audit_log a on a.id = e.audit_id
   where a.action = 'void_credit_memo' and e.business_id = '00000000-0000-4000-b000-00000000000a'), 'credit_voided,customer_credit_voided');
select pg_temp.expect('invoice 53 owes $1.00 again', pg_temp.state(3), 'unpaid 0 100');
select pg_temp.expect('voided again: nothing', (pg_temp.run('1', pg_temp.void('CM-1', 'Wrong invoice'))::jsonb ->> 'voided'), 'false');
select pg_temp.run('1', pg_temp.void('CM-5', 'Found the case'));
select pg_temp.expect('invoice 52 owes $1.00 again, the credit stays', pg_temp.state(2) || ' ' || pg_temp.credit(), 'partly_paid 100 100 100');

-- Never changed or taken away
select pg_temp.refused('changing a memo', 'money_locked', '1', 'update public.credit_memos set total_cents = 1 where number = ''CM-2'' and business_id = ''00000000-0000-4000-b000-00000000000a'' returning number');
select pg_temp.refused('voided back', 'money_locked', '1', 'update public.credit_memos set status = ''issued'' where number = ''CM-1'' and business_id = ''00000000-0000-4000-b000-00000000000a'' returning number');
select pg_temp.expect('the server may not delete one', has_table_privilege('service_role', 'public.credit_memos', 'DELETE') or has_table_privilege('service_role', 'public.credit_memo_items', 'DELETE'), false);
select pg_temp.refused('changing a line', 'money_locked', '1', 'update public.credit_memo_items set quantity = 1 returning quantity::text');

-- The emails: one per contact, after two minutes; voided before, none; voided after, a notice
select pg_temp.expect('CM-2 waits to go', pg_temp.notices('CM-2'), 'memo ar@test.invalid waiting');
select pg_temp.expect('CM-1 voided while waiting: not sent, no notice', pg_temp.notices('CM-1'), 'memo ar@test.invalid skipped');
select pg_temp.expect('due once Undo has passed', (select bool_and(n.due_at > now() + interval '140 seconds') from public.credit_memo_notices n where n.status = 'waiting'), true);
update public.credit_memo_notices set due_at = now() - interval '1 second' where status = 'waiting';
grant execute on function pg_temp.expect(text, anyelement, anyelement) to service_role;
set local role service_role;
select pg_temp.expect('the facts of CM-2', (select public.credit_memo_notice_facts(n.id) ->> 'number' || ' ' || (public.credit_memo_notice_facts(n.id) -> 'lines' -> 0 ->> 'reason')
  from public.credit_memo_notices n join public.credit_memos m on m.id = n.credit_memo_id where m.number = 'CM-2' and m.business_id = '00000000-0000-4000-b000-00000000000a'), 'CM-2 short');
select public.finish_credit_memo_notice(c.id, true, null) from public.claim_credit_memo_notices(50) c;
reset role;
select pg_temp.run('1', pg_temp.void('CM-2', 'Wrong count'));
select pg_temp.expect('CM-2 voided once sent: a notice', pg_temp.notices('CM-2'), 'memo ar@test.invalid sent, void ar@test.invalid waiting');
update public.business_settings set payments = payments || '{"receipts": false}' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.run('1', pg_temp.memo(1, jsonb_build_array(pg_temp.cl(1, 500, 'refused')), '8'));
select pg_temp.expect('receipts off: no email', pg_temp.notices('CM-6'), null::text);

-- Who reads what
select pg_temp.expect('the office reads every memo', pg_temp.as_person('1', 'select count(*)::text from public.credit_memos'), '6');
select pg_temp.expect('a customer reads the issued ones of its locations', pg_temp.as_person('2', 'select count(*)::text from public.credit_memos'), '3');
select pg_temp.expect('a customer reads no emails', pg_temp.as_person('2', 'select count(*)::text from public.credit_memo_notices'), '0');
select pg_temp.expect('another business reads none', pg_temp.as_person('5', 'select count(*)::text from public.credit_memos'), '0');
select pg_temp.expect('each issue and void is in the audit log',
  (select string_agg(action, ',' order by action) from (select distinct action from public.audit_log where entity = 'credit_memo') a), 'issue_credit_memo,void_credit_memo');

select 'credit_memos: all passed';
rollback;
