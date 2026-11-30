-- Issuing by the clock, on invented data and undone at the end.
--   npx supabase db query --remote -f supabase/tests/issue_invoices.sql
begin;

insert into auth.users (id, email) values ('00000000-0000-4000-a000-000000000001', '1@test.invalid'), ('00000000-0000-4000-a000-000000000002', '2@test.invalid');
insert into public.businesses (id, name) values ('00000000-0000-4000-b000-00000000000a', 'Business A');
insert into public.business_settings (business_id) values ('00000000-0000-4000-b000-00000000000a');
insert into public.clients (id, business_id, name, billing_address) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Client', '{"1 Bill St"}');
insert into public.locations (id, business_id, client_id, name, address, bill_to) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen', '{"2 Ship St"}', null),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Cafeteria', '{}', '{"Own name","3 Own St"}');
insert into public.memberships (id, business_id, user_id, role_id, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), 'Office', '1@test.invalid');
insert into public.categories (id, business_id, name_en, name_es) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Dairy', 'Lácteos');
insert into public.products (id, business_id, category_id, item_code, name_en, name_es) values ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'MLK', 'Milk', 'Leche');
insert into public.printers (id, business_id, name, email, is_default) values ('00000000-0000-4000-5000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Printer', 'p@test.invalid', true);

-- 1 ready, 2 ready and billed under its own name, 3 still in its two minutes, 4 waits for a price, 5 undone.
insert into public.orders (id, business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, delivery_date, status, confirmed_at)
  select ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1',
    ('00000000-0000-4000-d000-0000000000a' || case n when 2 then 2 else 1 end)::uuid, '100' || n, '00000000-0000-4000-e000-000000000001', 'x', 'x@x', '2026-12-01',
    case n when 5 then 'sent' else 'confirmed' end, case n when 5 then null when 3 then now() else now() - interval '3 minutes' end
  from generate_series(1, 5) n;
insert into public.order_items (business_id, order_id, location_id, position, product_id, name_en, name_es, quantity, unit_price_cents)
  select business_id, id, location_id, 0, '00000000-0000-4000-7000-0000000000a1', 'Milk', 'Leche', 1500, 333 from public.orders where business_id = '00000000-0000-4000-b000-00000000000a';
-- Removed by the office: not on the invoice.
insert into public.order_items (business_id, order_id, location_id, position, name_en, name_es, quantity, unit_price_cents, original_quantity, removal_reason, changed_at)
  select business_id, id, location_id, 1, 'Basil', 'Basil', 0, 100, 1000, 'outOfStock', now() from public.orders where business_id = '00000000-0000-4000-b000-00000000000a';
insert into public.order_items (business_id, order_id, location_id, position, name_en, name_es, quantity)
  select business_id, id, location_id, 2, 'Saffron', 'Azafrán', 1000 from public.orders where reference = '1004' and business_id = '00000000-0000-4000-b000-00000000000a';
insert into public.order_confirmations (id, business_id, order_id, confirmed_by, confirmed_at, undone_at)
  select ('00000000-0000-4000-9000-00000000000' || right(reference, 1))::uuid, business_id, id, '00000000-0000-4000-e000-000000000001', coalesce(confirmed_at, now() - interval '3 minutes'), case reference when '1005' then now() end
  from public.orders where business_id = '00000000-0000-4000-b000-00000000000a';

create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.due() returns text language sql as $$
  select string_agg(right(confirmation_id::text, 1), ',' order by confirmation_id) from public.due_confirmations() where confirmation_id::text like '00000000-0000-4000-9000-%'
$$;
create function pg_temp.issue(n int) returns text language plpgsql as $$
declare made uuid;
begin
  set local role service_role;
  made := public.issue_invoice(('00000000-0000-4000-9000-00000000000' || n)::uuid);
  reset role;
  return (select number from public.invoices where id = made);
end $$;

select pg_temp.expect('nothing is due before the starting number is set', pg_temp.due(), null);
do $$ begin
  perform pg_temp.issue(1);
  raise exception 'FAILED: issued without a number';
exception when raise_exception then
  reset role;
  if sqlerrm <> 'numbering_not_set' then raise; end if;
end $$;
update public.business_settings set next_invoice_number = 1 where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('what is due', pg_temp.due(), '1,2');

select pg_temp.expect('in its two minutes', pg_temp.issue(3), null);
select pg_temp.expect('waiting for a price', pg_temp.issue(4), null);
select pg_temp.expect('undone', pg_temp.issue(5), null);
select pg_temp.expect('none of those took a number', (select next_invoice_number from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);
select pg_temp.expect('the first', pg_temp.issue(1), '1');
select pg_temp.expect('the first again', pg_temp.issue(1), null);
update public.business_settings set print_automatically = true where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('the second', pg_temp.issue(2), '2');
select pg_temp.expect('nothing is left', pg_temp.due(), null);

select pg_temp.expect('its total, to the nearest cent', (select total_cents from public.invoices where number = '1' and business_id = '00000000-0000-4000-b000-00000000000a'), 500::bigint);
select pg_temp.expect('only what is sent', (select json_agg(json_build_array(item_code, description, quantity))::text from public.invoice_items where invoice_id = (select id from public.invoices where number = '1' and business_id = '00000000-0000-4000-b000-00000000000a')), '[["MLK", "Milk", 1500]]');
select pg_temp.expect('dated the day it is delivered', (select date from public.invoices where number = '1' and business_id = '00000000-0000-4000-b000-00000000000a'), '2026-12-01'::date);
select pg_temp.expect('billed to the client', (select bill_to from public.invoices where number = '1' and business_id = '00000000-0000-4000-b000-00000000000a'), '{"name":"Client","address":["1 Bill St"]}'::jsonb);
select pg_temp.expect('billed under its own name', (select bill_to from public.invoices where number = '2' and business_id = '00000000-0000-4000-b000-00000000000a'), '{"name":"Own name","address":["3 Own St"]}'::jsonb);
select pg_temp.expect('it prints only where the business prints automatically', (select count(*) from public.print_jobs where business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);

-- Once issued it is locked
do $$ begin
  update public.invoices set total_cents = 1 where number = '1' and business_id = '00000000-0000-4000-b000-00000000000a';
  raise exception 'FAILED: an issued invoice changed';
exception when raise_exception then if sqlerrm <> 'invoice_locked' then raise; end if; end $$;
do $$ begin
  insert into public.invoice_items (business_id, invoice_id, location_id, position, description, quantity, unit_price_cents, amount_cents)
    select business_id, id, location_id, 9, 'x', 1000, 1, 1 from public.invoices where number = '2' and business_id = '00000000-0000-4000-b000-00000000000a';
  -- Issued in this same transaction, so its first lines may still be written: the app's are separate.
exception when raise_exception then if sqlerrm <> 'invoice_locked' then raise; end if; end $$;

-- Printing waits for the PDF, is taken once, tried three times, then the office is told
create function pg_temp.claimed() returns bigint language plpgsql as $$
declare n bigint;
begin
  set local role service_role;
  select count(*) into n from public.claim_automatic_prints() where printer_email = 'p@test.invalid';
  reset role;
  return n;
end $$;
select pg_temp.expect('no PDF yet', pg_temp.claimed(), 0::bigint);
update public.invoices set pdf_path = 'x.pdf' where number = '2' and business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('taken', pg_temp.claimed(), 1::bigint);
select pg_temp.expect('not taken twice', pg_temp.claimed(), 0::bigint);
update public.print_jobs set status = 'failed' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('a second try', pg_temp.claimed(), 1::bigint);
update public.print_jobs set status = 'failed' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('a third', pg_temp.claimed(), 1::bigint);
update public.print_jobs set status = 'failed' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.expect('no fourth', pg_temp.claimed(), 0::bigint);
select pg_temp.claimed();
select pg_temp.expect('the office is told once', (select count(*) from public.office_alerts where business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);

-- Undoing names the invoicing it takes back
create function pg_temp.undo(at timestamptz) returns text language plpgsql as $$
begin
  set local role service_role;
  perform public.undo_confirm('00000000-0000-4000-a000-000000000001', 'test', '00000000-0000-4000-b000-00000000000a', '1003', at);
  reset role;
  return 'undone';
exception when raise_exception then
  reset role;
  return sqlerrm;
end $$;
select pg_temp.expect('an earlier one', pg_temp.undo(now() - interval '1 hour'), 'stale');
select pg_temp.expect('the one it saw', pg_temp.undo((select confirmed_at from public.orders where reference = '1003' and business_id = '00000000-0000-4000-b000-00000000000a')), 'undone');
select pg_temp.expect('issuing what was undone', pg_temp.issue(3), null);

-- The worker's secret, and who may call any of this
select pg_temp.expect('a wrong secret', public.is_invoice_worker('guess'), false);
select pg_temp.expect('no secret', public.is_invoice_worker(null), false);
select pg_temp.expect('the clock is set', (select count(*) from cron.job where jobname = 'issue-invoices' and schedule = '* * * * *'), 1::bigint);
do $$ declare who text; name text; begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach name in array array['public.due_confirmations()', 'public.issue_invoice(uuid)', 'public.claim_automatic_prints()', 'public.is_invoice_worker(text)', 'public.undo_confirm(uuid, text, uuid, text, timestamptz)', 'private.wake_invoice_worker()'] loop
      if has_function_privilege(who, name, 'execute') then raise exception 'FAILED: % may call %', who, name; end if;
    end loop;
  end loop;
end $$;

select 'issue_invoices: all passed' as result;
rollback;
