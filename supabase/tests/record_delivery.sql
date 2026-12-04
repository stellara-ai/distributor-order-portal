-- Signing invoices, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/record_delivery.sql
begin;

insert into auth.users (id, email) select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 5) n;
insert into public.businesses (id, name) values ('00000000-0000-4000-b000-00000000000a', 'A'), ('00000000-0000-4000-b000-00000000000b', 'B');
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Client');
insert into public.locations (id, business_id, client_id, name) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen'),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Cafeteria');
-- 1 office, 2 driver, 3 chef of the kitchen, 4 office of B, 5 office removed.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email, removed_at) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@x.x', null),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), null, false, 'Driver', '2@x.x', null),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', false, 'Chef', '3@x.x', null),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '4@x.x', null),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Gone', '5@x.x', now());
insert into public.membership_locations values ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');
-- 1 to 5 and 9 are due tomorrow or later, 6 today; 7 has no invoice, 8 an imported one. 5 is the cafeteria's.
insert into public.orders (id, business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, delivery_date, status, confirmed_at)
  select ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', ('00000000-0000-4000-d000-0000000000a' || case n when 5 then 2 else 1 end)::uuid,
    '100' || n, '00000000-0000-4000-e000-000000000003', 'x', 'x@x', (now() at time zone 'America/New_York')::date + case n when 6 then 0 else 1 end, 'confirmed', now() from generate_series(1, 9) n;
insert into public.invoices (id, business_id, client_id, location_id, order_id, number, date, bill_to, ship_to, total_cents, imported)
  select ('00000000-0000-4000-9000-00000000000' || right(reference, 1))::uuid, business_id, client_id, location_id, id, right(reference, 1), delivery_date, '{}', '{}', 200, reference = '1008' from public.orders where business_id = '00000000-0000-4000-b000-00000000000a' and reference <> '1007';
insert into public.invoice_items (id, business_id, invoice_id, location_id, position, description, quantity, unit_price_cents, amount_cents)
  select ('00000000-0000-4000-8000-0000000000' || i.number || n)::uuid, i.business_id, i.id, i.location_id, n, 'x', 1000, 100, 100 from public.invoices i, generate_series(1, 2) n where i.business_id = '00000000-0000-4000-b000-00000000000a';

create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.sign(person int, reference text, key int, outcome text, more jsonb default '{}') returns text language plpgsql as $$
declare place uuid := ('00000000-0000-4000-d000-0000000000a' || case reference when '1005' then 2 else 1 end)::uuid; made uuid;
begin
  set local role service_role;
  made := public.record_delivery(('00000000-0000-4000-a000-00000000000' || person)::uuid, 'test', reference, place, ('00000000-0000-4000-7000-' || lpad(key::text, 12, '0'))::uuid,
    jsonb_build_object('outcome', outcome, 'signer_name', 'Rosa', 'signed_at', now() + interval '1 hour',
      'signature_path', '00000000-0000-4000-b000-00000000000a/' || place || '/00000000-0000-4000-f000-00000000000' || right(reference, 1) || '/s.png') || more);
  reset role;
  return 'saved';
exception when raise_exception or check_violation or unique_violation then
  reset role;
  return case when sqlstate = 'P0001' then sqlerrm else sqlstate end;
end $$;
create function pg_temp.status(reference text) returns text language sql as $$
  select status from public.orders o where o.reference = status.reference and business_id = '00000000-0000-4000-b000-00000000000a'
$$;

-- Who may
select pg_temp.expect('another business', pg_temp.sign(4, '1001', 1, 'all_received'), 'not_allowed');
select pg_temp.expect('access removed', pg_temp.sign(5, '1001', 2, 'all_received'), 'not_allowed');
select pg_temp.expect('a client, while clients do not sign', pg_temp.sign(3, '1001', 3, 'signed_early'), 'not_allowed');
select pg_temp.expect('no invoice yet', pg_temp.sign(1, '1007', 4, 'all_received'), 'not_issued');
select pg_temp.expect('an imported invoice', pg_temp.sign(1, '1008', 5, 'all_received'), 'not_issued');
select pg_temp.expect('a file of another order', pg_temp.sign(1, '1001', 6, 'all_received', '{"signature_path":"00000000-0000-4000-b000-00000000000a/00000000-0000-4000-d000-0000000000a1/00000000-0000-4000-f000-000000000002/s.png"}'), 'not_allowed');
select pg_temp.expect('nobody signing', pg_temp.sign(1, '1001', 7, 'all_received', '{"signer_name":" "}'), '23514');

-- Everything arrived
select pg_temp.expect('the office', pg_temp.sign(1, '1001', 10, 'all_received'), 'saved');
select pg_temp.expect('the same save again', pg_temp.sign(1, '1001', 10, 'all_received'), 'saved');
select pg_temp.expect('it is delivered', pg_temp.status('1001'), 'delivered');
select pg_temp.expect('a second one', pg_temp.sign(2, '1001', 11, 'all_received'), 'closed');
select pg_temp.expect('never signed in the future', (select signed_at <= now() from public.deliveries where order_id = '00000000-0000-4000-f000-000000000001'), true);
select pg_temp.expect('a new name with no email cannot be told', (select details ->> 'told' from public.office_alerts where order_id = '00000000-0000-4000-f000-000000000001' and kind = 'new_signer'), 'false');
select pg_temp.expect('the name is remembered', (select count(*) from public.location_contacts where name = 'Rosa' and location_id = '00000000-0000-4000-d000-0000000000a1'), 1::bigint);

-- A user of the location, chosen on the office's device
select pg_temp.expect('a user of another location', pg_temp.sign(1, '1005', 12, 'all_received', '{"signer_contact_id":"00000000-0000-4000-e000-000000000003"}'), 'not_allowed');
select pg_temp.expect('the office''s own user', pg_temp.sign(1, '1005', 13, 'all_received', '{"signer_contact_id":"00000000-0000-4000-e000-000000000001"}'), 'not_allowed');
insert into public.membership_locations values ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');
select pg_temp.expect('a user of it', pg_temp.sign(1, '1005', 14, 'all_received', '{"signer_contact_id":"00000000-0000-4000-e000-000000000003"}'), 'saved');
delete from public.membership_locations where location_id = '00000000-0000-4000-d000-0000000000a2';
select pg_temp.expect('recorded as that user', (select signer_name || signer_membership_id::text from public.deliveries where order_id = '00000000-0000-4000-f000-000000000005'), 'Chef00000000-0000-4000-e000-000000000003');
select pg_temp.expect('who is not a new name', (select count(*) from public.office_alerts where order_id = '00000000-0000-4000-f000-000000000005'), 0::bigint);

-- A new name with an email is kept with it, and told
select pg_temp.expect('a new name with an email', pg_temp.sign(1, '1009', 15, 'signed_early', '{"signer_name":"Luz Prueba","signer_email":"luz@test.invalid"}'), 'saved');
select pg_temp.expect('the email is kept', (select email from public.location_contacts where name = 'Luz Prueba'), 'luz@test.invalid');
select pg_temp.expect('the office knows they can be told', (select details ->> 'told' from public.office_alerts where order_id = '00000000-0000-4000-f000-000000000009' and kind = 'new_signer'), 'true');
select pg_temp.expect('and they are told', (select count(*) from public.notification_events where order_id = '00000000-0000-4000-f000-000000000009' and event = 'signed_for_you'), 1::bigint);

-- Problems
select pg_temp.expect('no line named', pg_temp.sign(2, '1002', 20, 'exceptions', '{"items":[]}'), 'not_allowed');
select pg_temp.expect('a line of another invoice', pg_temp.sign(2, '1002', 21, 'exceptions', '{"items":[{"invoice_item_id":"00000000-0000-4000-8000-000000000031","problem":"refused","delivered_quantity":0}]}'), 'not_allowed');
select pg_temp.expect('short of nothing', pg_temp.sign(2, '1002', 22, 'exceptions', '{"items":[{"invoice_item_id":"00000000-0000-4000-8000-000000000021","problem":"short","delivered_quantity":1000}]}'), 'not_allowed');
select pg_temp.expect('a driver, short', pg_temp.sign(2, '1002', 23, 'exceptions', '{"items":[{"invoice_item_id":"00000000-0000-4000-8000-000000000021","problem":"short","delivered_quantity":400}]}'), 'saved');
select pg_temp.expect('the invoice is as it was', (select total_cents from public.invoices where id = '00000000-0000-4000-9000-000000000002'), 200::bigint);
select pg_temp.expect('no credit', (select count(*) from public.credit_memos where business_id = '00000000-0000-4000-b000-00000000000a'), 0::bigint);
select pg_temp.expect('the office is told', (select string_agg(kind, ',' order by kind) from public.office_alerts where order_id = '00000000-0000-4000-f000-000000000002'), 'delivery_problems');
select pg_temp.expect('on paper, with nobody named', pg_temp.sign(1, '1003', 30, 'signed_on_paper'), 'saved');
select pg_temp.expect('no signature kept', (select signature_path is null and signer_name is null from public.deliveries where order_id = '00000000-0000-4000-f000-000000000003'), true);

-- The client, on their own device
update public.businesses set client_signing = true where id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('a location not theirs', pg_temp.sign(3, '1005', 40, 'signed_early'), 'not_allowed');
select pg_temp.expect('on paper', pg_temp.sign(3, '1004', 42, 'signed_on_paper'), 'not_allowed');
select pg_temp.expect('not delivered yet', pg_temp.sign(3, '1004', 43, 'signed_early'), 'saved');
select pg_temp.expect('it is not delivered by that', pg_temp.status('1004'), 'confirmed');
select pg_temp.expect('as themselves, whatever name was sent', (select signer_name || (signer_contact_id is null)::text from public.deliveries where order_id = '00000000-0000-4000-f000-000000000004'), 'Cheftrue');
select pg_temp.expect('not delivered yet, twice', pg_temp.sign(3, '1004', 44, 'signed_early'), 'closed');
select pg_temp.expect('at the door, under that signature', pg_temp.sign(2, '1004', 46, 'all_received', '{"use_early":true,"signature_path":null,"signer_name":null}'), 'saved');
select pg_temp.expect('now it is delivered', pg_temp.status('1004'), 'delivered');
select pg_temp.expect('the same user signed', (select count(*) from public.deliveries where order_id = '00000000-0000-4000-f000-000000000004' and signer_membership_id = '00000000-0000-4000-e000-000000000003'), 2::bigint);

-- Not delivered yet, on the office's device, in a listed person's name: that person is told; nobody is told it was delivered
select pg_temp.expect('the office''s device, not delivered yet', pg_temp.sign(1, '1006', 45, 'signed_early'), 'saved');
select pg_temp.expect('it is not delivered by that either', pg_temp.status('1006'), 'confirmed');
select pg_temp.expect('Rosa is told, the customer is not told it was delivered',
  (select string_agg(event, ',' order by event) from public.notification_events where order_id = '00000000-0000-4000-f000-000000000006'), 'delivery_signed,signed_for_you');
select pg_temp.expect('once per invoice', pg_temp.sign(3, '1006', 47, 'signed_early'), 'closed');
-- Its invoice voided or revised, and the order confirmed again: that signature counts no more.
update public.orders set confirmed_at = now() + interval '1 minute' where reference = '1006' and business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('signed again for the invoice issued now', pg_temp.sign(3, '1006', 50, 'signed_early'), 'saved');
select pg_temp.expect('signing as themselves, they are told too',
  (select count(*) from public.notification_events where order_id = '00000000-0000-4000-f000-000000000006' and event = 'signed_for_you'), 2::bigint);
update public.locations set tell_signer = false where id = '00000000-0000-4000-d000-0000000000a1';
select pg_temp.expect('what arrived, on its day', pg_temp.sign(3, '1006', 48, 'all_received'), 'saved');
select pg_temp.expect('a location that does not tell the signer',
  (select count(*) from public.notification_events where order_id = '00000000-0000-4000-f000-000000000006' and event = 'signed_for_you'), 2::bigint);
update public.locations set tell_signer = null where id = '00000000-0000-4000-d000-0000000000a1';
update public.clients set client_signing = false where id = '00000000-0000-4000-c000-0000000000a1';
select pg_temp.expect('a client that does not sign', pg_temp.sign(3, '1004', 49, 'all_received'), 'not_allowed');

do $$ declare who text; begin
  foreach who in array array['anon', 'authenticated'] loop
    if has_function_privilege(who, 'public.record_delivery(uuid, text, text, uuid, uuid, jsonb)', 'execute') then raise exception 'FAILED: % may call it', who; end if;
  end loop;
end $$;

select 'record_delivery: all passed' as result;
rollback;
