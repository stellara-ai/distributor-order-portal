-- Correcting an issued invoice: the order goes back to be invoiced; a delivered order is final,
-- and invoicing it again replaces or revises the invoice; canceling only once the invoice is void,
-- the history's invoice steps and the customer's notice. Invented data,
-- undone at the end.
--   npx supabase db query --remote -f supabase/tests/invoice_corrections.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 5) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.business_settings (business_id, next_invoice_number) values
  ('00000000-0000-4000-b000-00000000000a', 56), ('00000000-0000-4000-b000-00000000000b', 1);
insert into public.price_lists (id, business_id, name) values ('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'List');
insert into public.clients (id, business_id, name, price_list_id) values
  ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1', '00000000-0000-4000-9000-0000000000a1');
insert into public.locations (id, business_id, client_id, name) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen');
-- 1 office A, 2 customer, 3 driver A who may not invoice, 5 office B.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@test.invalid'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Chef', '2@test.invalid'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), null, false, 'Driver', '3@test.invalid'),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000005', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '5@test.invalid');
update public.roles set permissions = array_remove(permissions, 'orders.invoice')
where business_id = '00000000-0000-4000-b000-00000000000a' and ready = 'driver';
insert into public.categories (id, business_id, name_en, name_es) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Dairy', 'Lácteos');
insert into public.products (id, business_id, category_id, name_en, name_es) values
  ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'Milk', 'Leche');
-- Orders 1001 to 1004, each two cases of milk at $1.00.
insert into public.orders (id, business_id, client_id, location_id, reference, placed_by, placed_by_name, placed_by_email, delivery_date)
  select ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-d000-0000000000a1', '100' || n, '00000000-0000-4000-e000-000000000002', 'Chef', '2@test.invalid', '2026-12-01'
  from generate_series(1, 4) n;
insert into public.order_items (id, business_id, order_id, location_id, position, product_id, name_en, name_es, quantity, unit_price_cents)
  select ('00000000-0000-4000-6000-0000000000' || n || '1')::uuid, '00000000-0000-4000-b000-00000000000a', ('00000000-0000-4000-f000-00000000000' || n)::uuid, '00000000-0000-4000-d000-0000000000a1', 0, '00000000-0000-4000-7000-0000000000a1', 'Milk', 'Leche', 2000, 100
  from generate_series(1, 4) n;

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
create function pg_temp.revision(ref text) returns int language sql as $$
  select revision from public.orders where business_id = '00000000-0000-4000-b000-00000000000a' and reference = ref
$$;
-- Invoices an order as the clock would: Invoice pressed, the time to undo passed, then issued.
create function pg_temp.invoice(ref text) returns uuid language plpgsql as $$
declare asked uuid;
begin
  perform pg_temp.run('1', format('select public.confirm_order($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, %s)', ref, pg_temp.revision(ref)));
  update public.orders set undo_until = now() - interval '1 second' where business_id = '00000000-0000-4000-b000-00000000000a' and reference = ref;
  select c.id into asked from public.order_confirmations c join public.orders o on o.id = c.order_id where o.reference = ref and o.business_id = '00000000-0000-4000-b000-00000000000a' and c.undone_at is null and c.invoice_id is null;
  return public.issue_invoice(asked);
end $$;
create function pg_temp.correct(ref text, reason text, method text default null) returns text language sql as $$
  select format('select public.correct_invoice($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, %s, %L, %L)', ref, pg_temp.revision(ref), reason, method)
$$;
create function pg_temp.edit(ref text, quantity int) returns text language sql as $$
  select format('select public.save_office_order($who, ''test'', ''edit_line'', ''00000000-0000-4000-b000-00000000000a'', %L, %s, %L, null)', ref, pg_temp.revision(ref),
    jsonb_build_object('seen_status', (select status from public.orders where business_id = '00000000-0000-4000-b000-00000000000a' and reference = ref), 'delivery_date', '2026-12-01',
      'items', jsonb_build_array(jsonb_build_object('product_id', '00000000-0000-4000-7000-0000000000a1', 'name_en', 'Milk', 'name_es', 'Leche', 'unit_en', '', 'unit_es', '', 'quantity', quantity, 'unit_price_cents', 100))))
$$;

-- Void and replace (the default)
select pg_temp.invoice('1001');
select pg_temp.expect('1001 is invoiced as 56', (select i.number from public.invoices i join public.orders o on o.id = i.order_id where o.reference = '1001' and o.business_id = '00000000-0000-4000-b000-00000000000a' and i.status = 'issued'), '56');
select pg_temp.refused('a line change once issued', 'invoiced', '1', pg_temp.edit('1001', 3000));
select pg_temp.refused('correcting without a reason', 'invalid', '1', pg_temp.correct('1001', '  '));
select pg_temp.refused('a driver who may not invoice', 'not_allowed', '3', pg_temp.correct('1001', 'Wrong price'));
select pg_temp.refused('another business', 'not_allowed', '5', pg_temp.correct('1001', 'Wrong price'));
select pg_temp.run('1', pg_temp.correct('1001', 'Wrong price'));
select pg_temp.run('1', pg_temp.correct('1001', 'Asked again'));
select pg_temp.expect('56 is void, with why', (select i.status || ' ' || r.reason || ' ' || coalesce(i.void_reason, 'moved') from public.invoices i join public.invoice_void_reasons r on r.invoice_id = i.id where i.number = '56' and i.business_id = '00000000-0000-4000-b000-00000000000a'), 'void Wrong price moved');
select pg_temp.expect('it keeps its lines', (select count(*) from public.invoice_items i join public.invoices v on v.id = i.invoice_id where v.number = '56' and v.business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);
select pg_temp.expect('it counts as nothing', (select count(*) from public.billable_invoices where number = '56' and business_id = '00000000-0000-4000-b000-00000000000a'), 0::bigint);
select pg_temp.expect('the order is back to be invoiced, tagged', (select status || ' ' || invoice_voided || ' ' || (confirmed_at is null) || ' ' || (correcting ->> 'method') from public.orders where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a'), 'sent true true void_and_replace');
select pg_temp.expect('the void is queued for the office and the customer, naming 56, once',
  (select string_agg(e.event || ' ' || (e.details ->> 'number'), ',' order by e.event) from public.notification_events e
   where e.event in ('invoice_voided', 'customer_invoice_voided') and e.business_id = '00000000-0000-4000-b000-00000000000a'), 'customer_invoice_voided 56,invoice_voided 56');
select pg_temp.run('1', pg_temp.edit('1001', 3000));
select pg_temp.invoice('1001');
select pg_temp.expect('57 replaces 56, once', (select string_agg(n.number || '>' || r.number, ',') from public.invoices n join public.invoices r on r.id = n.replaces where n.business_id = '00000000-0000-4000-b000-00000000000a'), '57>56');
select pg_temp.expect('with the corrected lines', (select total_cents from public.invoices where number = '57' and business_id = '00000000-0000-4000-b000-00000000000a'), 300::bigint);
select pg_temp.expect('the order is invoiced again, its tag kept', (select status || ' ' || invoice_voided || ' ' || coalesce(correcting::text, 'none') from public.orders where reference = '1001' and business_id = '00000000-0000-4000-b000-00000000000a'), 'confirmed true none');
select pg_temp.expect('the void is frozen', (select count(*) from public.invoices where number = '56' and status = 'void' and business_id = '00000000-0000-4000-b000-00000000000a'), 1::bigint);
do $$ begin
  update public.invoices set void_reason = 'changed' where number = '56' and business_id = '00000000-0000-4000-b000-00000000000a';
  raise exception 'FAILED: a void invoice was changed';
exception when raise_exception then
  if sqlerrm <> 'invoice_locked' then raise; end if;
end $$;
update public.invoices set void_pdf_path = 'a/b/c/56_void.pdf' where number = '56' and business_id = '00000000-0000-4000-b000-00000000000a';
do $$ begin
  update public.invoices set void_pdf_path = 'again.pdf' where number = '56' and business_id = '00000000-0000-4000-b000-00000000000a';
  raise exception 'FAILED: a void copy was given twice';
exception when raise_exception then
  if sqlerrm <> 'invoice_locked' then raise; end if;
end $$;
select pg_temp.expect('the customer is told, with the new number and the one it replaces',
  (select string_agg(e.details ->> 'number' || ' ' || (e.details ->> 'replaces'), ',') from public.notification_events e where e.event = 'invoice_corrected' and e.business_id = '00000000-0000-4000-b000-00000000000a'), '57 56');

-- Revise under the same number
update public.business_settings set correction_method = 'revise' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.invoice('1002');
select pg_temp.expect('1002 is invoiced as 58', (select i.number from public.invoices i join public.orders o on o.id = i.order_id where o.reference = '1002' and o.business_id = '00000000-0000-4000-b000-00000000000a' and i.status = 'issued'), '58');
select pg_temp.run('1', pg_temp.correct('1002', 'Short one case'));
select pg_temp.expect('back to be invoiced, not tagged as voided', (select status || ' ' || (confirmed_at is null) || ' ' || invoice_voided from public.orders where reference = '1002' and business_id = '00000000-0000-4000-b000-00000000000a'), 'sent true false');
select pg_temp.expect('58 stays until invoiced again', (select status || ' ' || revision from public.invoices where number = '58' and business_id = '00000000-0000-4000-b000-00000000000a'), 'issued 1');
select pg_temp.run('1', pg_temp.edit('1002', 1000));
select pg_temp.invoice('1002');
select pg_temp.expect('invoiced again', (select status from public.orders where reference = '1002' and business_id = '00000000-0000-4000-b000-00000000000a'), 'confirmed');
select pg_temp.expect('58 is version 2, with the new total', (select revision || ' ' || total_cents from public.invoices where number = '58' and business_id = '00000000-0000-4000-b000-00000000000a'), '2 100');
select pg_temp.expect('version 1 is kept whole', (select (contents ->> 'total_cents') || ' ' || reason from public.invoice_revisions r join public.invoices i on i.id = r.invoice_id where i.number = '58' and r.revision = 1), '200 Short one case');
select pg_temp.expect('no new number was used', (select next_invoice_number from public.business_settings where business_id = '00000000-0000-4000-b000-00000000000a'), 59::bigint);

-- Asked each time
update public.business_settings set correction_method = 'ask' where business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.invoice('1003');
select pg_temp.expect('1003 is invoiced as 59', (select i.number from public.invoices i join public.orders o on o.id = i.order_id where o.reference = '1003' and o.business_id = '00000000-0000-4000-b000-00000000000a' and i.status = 'issued'), '59');
select pg_temp.refused('asking without a method', 'invalid', '1', pg_temp.correct('1003', 'Wrong product'));

-- The business may not cancel an invoiced order: its invoice is voided first, then the order may go
create function pg_temp.office_cancel(ref text) returns text language sql as $$
  select format('select public.save_office_order($who, ''test'', ''office_cancel'', ''00000000-0000-4000-b000-00000000000a'', %L, %s, %L, null)', ref, pg_temp.revision(ref),
    jsonb_build_object('seen_status', (select status from public.orders where business_id = '00000000-0000-4000-b000-00000000000a' and reference = ref), 'delivery_date', '2026-12-01', 'cancel_reason', 'Duplicate order', 'items', '[]'::jsonb))
$$;
select pg_temp.refused('canceling an invoiced order', 'invoiced', '1', pg_temp.office_cancel('1003'));
select pg_temp.run('1', pg_temp.correct('1003', 'Duplicate order', 'void_and_replace'));
select pg_temp.run('1', pg_temp.office_cancel('1003'));
select pg_temp.expect('1003 is canceled once 59 is void', (select o.status || ' ' || i.status from public.orders o join public.invoices i on i.order_id = o.id where o.reference = '1003' and o.business_id = '00000000-0000-4000-b000-00000000000a'), 'canceled void');

-- A delivered order is final: its invoice is not voided or revised, and it is not canceled
update public.orders set status = 'delivered', delivered_at = now() where reference = '1002' and business_id = '00000000-0000-4000-b000-00000000000a';
select pg_temp.refused('voiding a delivered order''s invoice', 'closed', '1', pg_temp.correct('1002', 'Found later', 'void_and_replace'));
select pg_temp.refused('canceling a delivered order', 'closed', '1', pg_temp.office_cancel('1002'));
select pg_temp.refused('adding to a delivered order', 'closed', '1', format('select public.save_office_order($who, ''test'', ''add_line'', ''00000000-0000-4000-b000-00000000000a'', ''1002'', %s, %L, null)', pg_temp.revision('1002'),
  jsonb_build_object('seen_status', 'delivered', 'delivery_date', '2026-12-01', 'items', '[]'::jsonb)));

-- Void invoice and cancel the order in one step: only when voiding, told as the business's cancel
select pg_temp.invoice('1004');
select pg_temp.refused('canceling with a revision', 'invalid', '1', format('select public.correct_invoice($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''1004'', %s, ''Duplicate order'', ''revise'', true)', pg_temp.revision('1004')));
select pg_temp.run('1', format('select public.correct_invoice($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''1004'', %s, ''Duplicate order'', ''void_and_replace'', true)', pg_temp.revision('1004')));
select pg_temp.expect('1004 is canceled, its invoice void, with why', (select o.status || ' ' || r.cancel_reason || ' ' || i.status || ' ' || o.invoice_voided || ' ' || coalesce(o.cancel_reason, 'moved') from public.orders o join public.invoices i on i.order_id = o.id join public.order_office_reasons r on r.order_id = o.id where o.reference = '1004' and o.business_id = '00000000-0000-4000-b000-00000000000a'), 'canceled Duplicate order void true moved');
select pg_temp.expect('logged as a void, then the business''s cancel', (select string_agg(a.action, ',' order by a.at, a.action desc) from public.audit_log a where a.business_id = '00000000-0000-4000-b000-00000000000a' and a.details ->> 'reference' = '1004' and a.action in ('void_invoice', 'office_cancel')), 'void_invoice,office_cancel');

-- The history: each invoice step names its invoice; the customer sees all but a revision being opened
grant execute on function pg_temp.expect(text, anyelement, anyelement) to authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select pg_temp.expect('the office sees every invoice step',
  (select string_agg(h.action || ':' || (h.invoice ->> 'number'), ',' order by h.at) from (select * from public.order_history('00000000-0000-4000-d000-0000000000a1', '1002')) h where h.invoice is not null),
  'issue_invoice:58,open_revision:58,revise_invoice:58');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
-- Invoice corrections start hidden from customers (owner, 2026-12-12); shown, the revision but never its opening.
select pg_temp.expect('the customer sees the invoice, not its correction',
  (select string_agg(h.action, ',' order by h.at) from public.order_history('00000000-0000-4000-d000-0000000000a1', '1002') h where h.invoice is not null),
  'issue_invoice');
reset role;
insert into public.event_settings (business_id, side, event, setting, value)
  select l.business_id, 'customers', 'invoice_corrected', 'page', true from public.locations l where l.id = '00000000-0000-4000-d000-0000000000a1';
set local role authenticated;
select pg_temp.expect('shown when the business says: the revision, not its opening',
  (select string_agg(h.action, ',' order by h.at) from public.order_history('00000000-0000-4000-d000-0000000000a1', '1002') h where h.invoice is not null),
  'issue_invoice,revise_invoice');
-- The office's reasons are its own: the customer reads none, wherever it looks.
select pg_temp.expect('the customer reads no reason of the office''s',
  (select (select count(*) from public.order_office_reasons) + (select count(*) from public.invoice_void_reasons)
    + (select count(*) from public.orders where cancel_reason is not null or correcting ? 'reason')
    + (select count(*) from public.invoices where void_reason is not null))::text, '0');
reset role;

do $$ declare who text; name text; begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach name in array array['public.correct_invoice(uuid, text, uuid, text, int, text, text, boolean)', 'private.write_invoice(uuid, uuid, uuid)', 'private.write_invoice_lines(uuid, uuid, text)', 'private.revise_invoice(uuid, uuid, uuid, text)'] loop
      if has_function_privilege(who, name, 'execute') then raise exception 'FAILED: % may call %', who, name; end if;
    end loop;
  end loop;
end $$;

select 'invoice_corrections: all passed' as result;
rollback;
