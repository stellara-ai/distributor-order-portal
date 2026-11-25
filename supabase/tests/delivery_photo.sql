-- Adding a forgotten photo, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/delivery_photo.sql
begin;

insert into auth.users (id, email) select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 4) n;
insert into public.businesses (id, name, client_signing) values ('00000000-0000-4000-b000-00000000000a', 'A', true), ('00000000-0000-4000-b000-00000000000b', 'B', true);
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Client');
insert into public.locations (id, business_id, client_id, name) values ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen');
insert into public.memberships (id, business_id, user_id, role, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', 'admin', null, false, 'Office', '1@x.x'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', 'client', '00000000-0000-4000-c000-0000000000a1', true, 'Chef', '2@x.x'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000003', 'admin', null, false, 'Office B', '3@x.x'),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000004', 'driver', null, false, 'Driver', '4@x.x');
insert into public.orders (id, business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, delivery_date, status, confirmed_at)
  select ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-d000-0000000000a1', '100' || n, '00000000-0000-4000-e000-000000000002', 'x', 'x@x', current_date, 'confirmed', now() from generate_series(1, 3) n;
insert into public.invoices (id, business_id, client_id, location_id, order_id, number, date, bill_to, ship_to, total_cents)
  select ('00000000-0000-4000-9000-00000000000' || right(reference, 1))::uuid, business_id, client_id, location_id, id, right(reference, 1), delivery_date, '{}', '{}', 200 from public.orders where business_id = '00000000-0000-4000-b000-00000000000a';
-- 1 and 3 on paper without a photo, 2 signed on screen.
insert into public.deliveries (business_id, location_id, order_id, invoice_id, outcome, signer_name, signature_path, recorded_by, signed_at, submit_key)
  select business_id, location_id, order_id, id, case number when '2' then 'all_received' else 'signed_on_paper' end, case number when '2' then 'Rosa' end, case number when '2' then 's.png' end, '00000000-0000-4000-e000-000000000001', now(), gen_random_uuid()
  from public.invoices where business_id = '00000000-0000-4000-b000-00000000000a';

create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.photo(person int, reference text, file text) returns text language plpgsql as $$
begin
  set local role service_role;
  perform public.add_delivery_photo(('00000000-0000-4000-a000-00000000000' || person)::uuid, 'test', reference, '00000000-0000-4000-d000-0000000000a1', file);
  reset role;
  return 'saved';
exception when raise_exception then
  reset role;
  return sqlerrm;
end $$;
create function pg_temp.path(n int, file text) returns text language sql as $$
  select '00000000-0000-4000-b000-00000000000a/00000000-0000-4000-d000-0000000000a1/00000000-0000-4000-f000-00000000000' || n || '/' || file
$$;

select pg_temp.expect('a chef', pg_temp.photo(2, '1001', pg_temp.path(1, 'a.jpg')), 'not_allowed');
select pg_temp.expect('another business', pg_temp.photo(3, '1001', pg_temp.path(1, 'a.jpg')), 'not_allowed');
select pg_temp.expect('a file of another order', pg_temp.photo(1, '1001', pg_temp.path(3, 'a.jpg')), 'not_allowed');
select pg_temp.expect('no file', pg_temp.photo(1, '1001', null), 'not_allowed');
select pg_temp.expect('one signed on screen', pg_temp.photo(1, '1002', pg_temp.path(2, 'a.jpg')), 'closed');
select pg_temp.expect('the office', pg_temp.photo(1, '1001', pg_temp.path(1, 'a.jpg')), 'saved');
select pg_temp.expect('the same photo again', pg_temp.photo(1, '1001', pg_temp.path(1, 'a.jpg')), 'saved');
select pg_temp.expect('never another in its place', pg_temp.photo(1, '1001', pg_temp.path(1, 'b.jpg')), 'closed');
select pg_temp.expect('a driver', pg_temp.photo(4, '1003', pg_temp.path(3, 'a.jpg')), 'saved');
select pg_temp.expect('who and when', (select photo_added_by = '00000000-0000-4000-e000-000000000001' and photo_added_at is not null from public.deliveries where order_id = '00000000-0000-4000-f000-000000000001'), true);
select pg_temp.expect('once in the audit log', (select count(*) from public.audit_log where entity_id = '00000000-0000-4000-f000-000000000001' and action = 'add_delivery_photo'), 1::bigint);
do $$ declare who text; begin
  foreach who in array array['anon', 'authenticated'] loop
    if has_function_privilege(who, 'public.add_delivery_photo(uuid, text, text, uuid, text)', 'execute') then raise exception 'FAILED: % may call it', who; end if;
  end loop;
end $$;

select 'delivery_photo: all passed' as result;
rollback;
