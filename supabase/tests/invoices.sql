-- Locked invoices, their numbers, deliveries, printing, and who sees them; invented data, undone at the end.
--   npx supabase db query --remote -f supabase/tests/invoices.sql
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

insert into public.business_settings (business_id) values ('00000000-0000-4000-b000-00000000000a'), ('00000000-0000-4000-b000-00000000000b');
insert into public.client_settings (client_id, business_id) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a');

create function pg_temp.refused(what text, as_role text, statement text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}', true);
  execute format('set local role %I', as_role);
  begin
    execute statement;
    set constraints all immediate;
  exception when insufficient_privilege or foreign_key_violation or check_violation or unique_violation or raise_exception then
    reset role; return;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;

-- Like refused, but for the server, and for one reason only.
create function pg_temp.raises(what text, reason text, statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when raise_exception then
    if sqlerrm = reason then return; end if;
    raise;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;
create function pg_temp.same(what text, got text, wanted text) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;

-- Numbers: refused until set, then one after another; per client with its prefix.
select pg_temp.raises('a number before the start is set', 'numbering_not_set', $q$select private.next_invoice_number('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1')$q$);
update public.business_settings set next_invoice_number = 303104 where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.same('first number', private.next_invoice_number('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1'), '303104');
select pg_temp.same('second number', private.next_invoice_number('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a2'), '303105');
update public.business_settings set numbering = 'per_client' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.raises('a number without the client''s prefix', 'numbering_not_set', $q$select private.next_invoice_number('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1')$q$);
update public.client_settings set invoice_prefix = 'HIA', next_invoice_number = 1001;
select pg_temp.same('a client''s number', private.next_invoice_number('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1'), 'HIA-1001');
select pg_temp.same('the client''s next', private.next_invoice_number('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1'), 'HIA-1002');

-- One invoice for each order.
insert into public.invoices (id, business_id, client_id, location_id, order_id, number, date, bill_to, ship_to, total_cents)
  select ('00000000-0000-4000-1000-0000000000' || right(o.id::text, 2))::uuid, o.business_id, o.client_id, o.location_id, o.id, '50' || o.reference, '2026-12-01', '{}', '{}', 100
  from public.orders o where o.id::text like '00000000-0000-4000-f000-%';
insert into public.invoice_items (id, business_id, invoice_id, location_id, position, description, quantity, unit_price_cents, amount_cents)
  select ('00000000-0000-4000-2000-0000000000' || right(id::text, 2))::uuid, business_id, id, location_id, 0, 'Milk', 500, 199, 100 from public.invoices where id::text like '00000000-0000-4000-1000-%';

-- Locked: not its money, its number, its lines, nor taken away.
select pg_temp.raises('change the total', 'invoice_locked', $q$update public.invoices set total_cents = 1 where id = '00000000-0000-4000-1000-0000000000a1'$q$);
select pg_temp.raises('change the number', 'invoice_locked', $q$update public.invoices set number = '1' where id = '00000000-0000-4000-1000-0000000000a1'$q$);
select pg_temp.raises('change who it is billed to', 'invoice_locked', $q$update public.invoices set bill_to = '{"x":1}' where id = '00000000-0000-4000-1000-0000000000a1'$q$);
select pg_temp.raises('delete it', 'invoice_locked', $q$delete from public.invoices where id = '00000000-0000-4000-1000-0000000000a1'$q$);
select pg_temp.raises('change a line', 'invoice_locked', $q$update public.invoice_items set quantity = 1000, amount_cents = 199 where id = '00000000-0000-4000-2000-0000000000a1'$q$);
select pg_temp.raises('delete a line', 'invoice_locked', $q$delete from public.invoice_items where id = '00000000-0000-4000-2000-0000000000a1'$q$);
select pg_temp.raises('a revision without keeping the last', 'invoice_locked', $q$update public.invoices set revision = 2, total_cents = 1 where id = '00000000-0000-4000-1000-0000000000a1'$q$);
update public.invoices set pdf_path = 'x.pdf' where id = '00000000-0000-4000-1000-0000000000a1';
do $$ begin
  -- Issued by an earlier transaction, as any invoice is by the time someone edits it.
  alter table public.invoices disable trigger keep_invoice_locked;
  update public.invoices set issued_in = '3' where id = '00000000-0000-4000-1000-0000000000a1';
  alter table public.invoices enable trigger keep_invoice_locked;
end $$;
select pg_temp.raises('add a line later', 'invoice_locked', $q$insert into public.invoice_items (business_id, invoice_id, location_id, position, description, quantity, unit_price_cents, amount_cents) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-1000-0000000000a1', '00000000-0000-4000-d000-0000000000a1', 1, 'x', 1000, 1, 1)$q$);
update public.invoices set pdf_path = 'y.pdf' where id = '00000000-0000-4000-1000-0000000000a1';
select pg_temp.raises('add a line after touching it', 'invoice_locked', $q$insert into public.invoice_items (business_id, invoice_id, location_id, position, description, quantity, unit_price_cents, amount_cents) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-1000-0000000000a1', '00000000-0000-4000-d000-0000000000a1', 1, 'x', 1000, 1, 1)$q$);

-- Revised: the version before is kept, the lines change, and then it locks again.
insert into public.invoice_revisions (invoice_id, revision, business_id, contents) values ('00000000-0000-4000-1000-0000000000a1', 1, '00000000-0000-4000-b000-00000000000a', '{}');
update public.invoice_items set quantity = 1000, amount_cents = 199 where id = '00000000-0000-4000-2000-0000000000a1';
update public.invoices set revision = 2, total_cents = 199 where id = '00000000-0000-4000-1000-0000000000a1';
select pg_temp.raises('change a line of the new revision', 'invoice_locked', $q$update public.invoice_items set quantity = 500, amount_cents = 100 where id = '00000000-0000-4000-2000-0000000000a1'$q$);
select pg_temp.refused('rewrite a kept version', 'service_role', $q$update public.invoice_revisions set contents = '{"x":1}'$q$);

-- Void: final, and no longer owed; another may then take its place.
select pg_temp.refused('two invoices that count for one order', 'service_role', $q$insert into public.invoices (business_id, client_id, location_id, order_id, number, date, bill_to, ship_to, total_cents) select business_id, client_id, location_id, order_id, '9', date, '{}', '{}', 1 from public.invoices where id = '00000000-0000-4000-1000-0000000000a2'$q$);
update public.invoices set status = 'void', voided_at = now(), void_reason = 'x' where id = '00000000-0000-4000-1000-0000000000a2';
select pg_temp.raises('bring back a void invoice', 'invoice_locked', $q$update public.invoices set status = 'issued', voided_at = null where id = '00000000-0000-4000-1000-0000000000a2'$q$);
select pg_temp.raises('change a line of a void invoice', 'invoice_locked', $q$update public.invoice_items set description = 'x' where id = '00000000-0000-4000-2000-0000000000a2'$q$);
insert into public.invoices (business_id, client_id, location_id, order_id, number, date, bill_to, ship_to, total_cents, replaces)
  select business_id, client_id, location_id, order_id, '9', date, '{}', '{}', 1, id from public.invoices where id = '00000000-0000-4000-1000-0000000000a2';
select pg_temp.refused('one number twice', 'service_role', $q$update public.invoices set number = '9' where id = '00000000-0000-4000-1000-0000000000a3'$q$);
select pg_temp.refused('an amount that is not price times quantity', 'service_role', $q$insert into public.invoice_items (business_id, invoice_id, location_id, position, description, quantity, unit_price_cents, amount_cents) select business_id, id, location_id, 5, 'x', 500, 199, 99 from public.invoices where number = '9'$q$);

insert into public.credit_memos (id, business_id, location_id, invoice_id, number, total_cents, source, status) values
  ('00000000-0000-4000-3000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-1000-0000000000a1', 'CM-1', 50, 'office', 'issued'),
  ('00000000-0000-4000-3000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-1000-0000000000a1', 'CM-2', 25, 'office', 'draft');
select pg_temp.same('owed is the total less issued credits, and void invoices are not owed',
  (select string_agg(number || ':' || owed_cents, ' ' order by number) from public.billable_invoices where business_id = '00000000-0000-4000-b000-00000000000a' and location_id <> '00000000-0000-4000-d000-0000000000a3'), '5011:149 9:1');

-- Deliveries, printers and jobs.
insert into public.deliveries (id, business_id, location_id, order_id, invoice_id, outcome, signer_name, signature_path, recorded_by, signed_at, submit_key)
  values ('00000000-0000-4000-4000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-f000-0000000000a1', '00000000-0000-4000-1000-0000000000a1', 'exceptions', 'Ana', 'x.png', '00000000-0000-4000-e000-000000000002', now(), gen_random_uuid());
insert into public.delivery_items values ('00000000-0000-4000-4000-000000000001', '00000000-0000-4000-2000-0000000000a1', '00000000-0000-4000-1000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', 'short', 500);
select pg_temp.refused('a delivery signed by no one', 'service_role', $q$insert into public.deliveries (business_id, location_id, order_id, invoice_id, outcome, recorded_by, signed_at, submit_key) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a3', '00000000-0000-4000-f000-0000000000a3', '00000000-0000-4000-1000-0000000000a3', 'all_received', '00000000-0000-4000-e000-000000000002', now(), gen_random_uuid())$q$);
select pg_temp.refused('an order delivered twice', 'service_role', $q$insert into public.deliveries (business_id, location_id, order_id, invoice_id, outcome, recorded_by, signed_at, submit_key) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-f000-0000000000a1', '00000000-0000-4000-1000-0000000000a1', 'signed_on_paper', '00000000-0000-4000-e000-000000000002', now(), gen_random_uuid())$q$);
insert into public.printers (id, business_id, name, email, is_default) values
  ('00000000-0000-4000-5000-00000000000a', '00000000-0000-4000-b000-00000000000a', 'Office', 'a@printer.invalid', true),
  ('00000000-0000-4000-5000-00000000000b', '00000000-0000-4000-b000-00000000000b', 'Office', 'b@printer.invalid', true);
select pg_temp.refused('two default printers', 'service_role', $q$insert into public.printers (business_id, name, email, is_default) values ('00000000-0000-4000-b000-00000000000a', 'Second', 'c@printer.invalid', true)$q$);
insert into public.print_jobs (business_id, invoice_id, printer_id, revision, automatic, submit_key) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-1000-0000000000a1', '00000000-0000-4000-5000-00000000000a', 1, true, gen_random_uuid());
select pg_temp.refused('printing by itself twice', 'service_role', $q$insert into public.print_jobs (business_id, invoice_id, printer_id, revision, automatic, submit_key) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-1000-0000000000a1', '00000000-0000-4000-5000-00000000000a', 1, true, gen_random_uuid())$q$);
select pg_temp.refused('A''s invoice on B''s printer', 'service_role', $q$insert into public.print_jobs (business_id, invoice_id, printer_id, revision, submit_key) values ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-1000-0000000000a1', '00000000-0000-4000-5000-00000000000b', 1, gen_random_uuid())$q$);
insert into public.office_alerts (business_id, kind) values ('00000000-0000-4000-b000-00000000000a', 'new_signer'), ('00000000-0000-4000-b000-00000000000b', 'new_signer');
insert into storage.objects (bucket_id, name)
  select bucket, l.business_id || '/' || l.id || '/x' from public.locations l, unnest(array['invoices', 'delivery-proofs']) bucket where l.id::text like '00000000-0000-4000-d000-%';

create function pg_temp.seen(person text) returns text language plpgsql as $$
declare t text; n int; result text := '';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  foreach t in array array['invoices','invoice_items','invoice_revisions','deliveries','delivery_items','office_alerts','credit_memos','billable_invoices','printers','print_jobs'] loop
    execute format('select count(*) from public.%I', t) into n;
    result := result || n || ' ';
  end loop;
  select count(*) into n from storage.objects where bucket_id in ('invoices', 'delivery-proofs');
  reset role;
  return result || n;
end $$;
--                                            inv items rev del d.items alerts credits owed printers jobs files
select pg_temp.same('office A reads',  pg_temp.seen('1'), '4 3 1 1 1 1 2 3 1 1 6');
select pg_temp.same('driver A reads',  pg_temp.seen('2'), '4 3 0 1 1 0 0 3 0 0 6');
select pg_temp.same('a chef reads',    pg_temp.seen('3'), '1 1 0 1 1 0 1 1 0 0 2');
select pg_temp.same('a head chef',     pg_temp.seen('4'), '3 2 0 1 1 0 1 2 0 0 4');
select pg_temp.same('office B reads',  pg_temp.seen('5'), '1 1 0 0 0 1 0 1 1 0 2');
select pg_temp.same('a stranger',      pg_temp.seen('6'), '0 0 0 0 0 0 0 0 0 0 0');

do $$ declare t text; begin
  foreach t in array array['invoices','invoice_items','invoice_revisions','order_confirmations','deliveries','delivery_items','office_alerts','credit_memos','credit_memo_items','printers','print_jobs'] loop
    perform pg_temp.refused('insert into ' || t, 'authenticated', format('insert into public.%I default values', t));
    perform pg_temp.refused('delete from ' || t, 'authenticated', format('delete from public.%I', t));
    perform pg_temp.refused('signed out read of ' || t, 'anon', format('select 1 from public.%I', t));
  end loop;
end $$;
select pg_temp.refused('signed out read of what is owed', 'anon', 'select 1 from public.billable_invoices');
select pg_temp.refused('take a number from the app', 'authenticated', $q$select private.next_invoice_number('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1')$q$);
select pg_temp.refused('put a signature in from the app', 'authenticated', $q$insert into storage.objects (bucket_id, name) values ('delivery-proofs', '00000000-0000-4000-b000-00000000000a/x/y')$q$);

select 'invoices: all passed' as result;
rollback;
