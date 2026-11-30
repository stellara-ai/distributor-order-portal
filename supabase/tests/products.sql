-- Who may keep the products, and what saving and importing them allow and refuse, on invented data
-- and undone at the end.
--   npx supabase db query --remote -f supabase/tests/products.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 4) n;
-- Each new business gets its ready-made roles.
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1');
-- 1 Administrador of A, 2 Facturación of A (no "Products"), 3 a client's person of A, 4 Administrador of B.
insert into public.memberships (business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@test.invalid'),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'billing'), null, false, 'Billing', '2@test.invalid'),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Chef', '3@test.invalid'),
  ('00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000004', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), null, false, 'Office B', '4@test.invalid');
insert into public.categories (id, business_id, name_en, name_es, position) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Produce', 'Frutas', 1),
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-b000-00000000000b', 'Other', 'Otro', 1);
insert into public.products (id, business_id, category_id, item_code, name_en, name_es) values
  ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'P AGFN', 'Apple', 'Manzana'),
  ('00000000-0000-4000-7000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', null, 'Pear', 'Pera'),
  ('00000000-0000-4000-7000-0000000000b1', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-8000-0000000000b1', 'P AGFN', 'Apple B', 'Manzana B');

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
  exception
    when raise_exception then
      reset role;
      if sqlerrm <> wanted then raise exception 'FAILED %: refused with %, wanted %', what, sqlerrm, wanted; end if;
      return;
    when unique_violation then
      reset role;
      if wanted <> 'unique' then raise exception 'FAILED %: refused as a duplicate, wanted %', what, wanted; end if;
      return;
  end;
  raise exception 'FAILED %: it was allowed', what;
end $$;
create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.save(product jsonb) returns text language sql as $$
  select format('select public.save_product($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L)', product)
$$;
create function pg_temp.import(products jsonb) returns text language sql as $$
  select format('select public.import_products($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L)', products)
$$;
create function pg_temp.product(code text) returns public.products language sql as $$
  select * from public.products p where p.business_id = '00000000-0000-4000-b000-00000000000a' and p.item_code = code
$$;

-- Who may not
select pg_temp.refused(who || ' adds a product', 'not_allowed', person, pg_temp.save('{"item_code":"P X","name_en":"X","category_id":"00000000-0000-4000-8000-0000000000a1"}'))
  from (values ('billing, without "Products"', '2'), ('a client''s person', '3'), ('another business', '4')) as t(who, person);
select pg_temp.refused('billing imports', 'not_allowed', '2', pg_temp.import('[]'));

-- Adding and changing one
select pg_temp.run('1', pg_temp.save('{"item_code":" P HSN ","name_en":"Sage","unit_en":"1 LB","category_id":"00000000-0000-4000-8000-0000000000a1","traceability_list":true}'));
select pg_temp.expect('the code trimmed, the Spanish taken from the English', (select row(p.name_es, p.unit_es, p.traceability_list, p.active)::text from public.products p where p.item_code = 'P HSN'), '(Sage,"1 LB",t,t)');
select pg_temp.refused('a code another product has, in another case', 'unique', '1', pg_temp.save('{"item_code":"p  agfn","name_en":"Copy","category_id":"00000000-0000-4000-8000-0000000000a1"}'));
select pg_temp.refused('no code', 'invalid', '1', pg_temp.save('{"item_code":"  ","name_en":"No code","category_id":"00000000-0000-4000-8000-0000000000a1"}'));
select pg_temp.refused('another business''s category', 'invalid', '1', pg_temp.save('{"item_code":"P Y","name_en":"Y","category_id":"00000000-0000-4000-8000-0000000000b1"}'));
select pg_temp.refused('another business''s product', 'not_allowed', '1', pg_temp.save('{"id":"00000000-0000-4000-7000-0000000000b1","item_code":"P Z","name_en":"Z","category_id":"00000000-0000-4000-8000-0000000000a1"}'));
select pg_temp.run('1', pg_temp.save('{"id":"00000000-0000-4000-7000-0000000000a2","item_code":"P PR","name_en":"Pear","name_es":"Pera","category_name":"herbs"}'));
select pg_temp.run('1', pg_temp.save('{"item_code":"P BS","name_en":"Basil","category_name":"Herbs"}'));
select pg_temp.expect('a product from before gets its code', (pg_temp.product('P PR')).name_es, 'Pera');
select pg_temp.expect('one new category for both spellings', (select count(*) from public.categories c where c.business_id = '00000000-0000-4000-b000-00000000000a' and lower(c.name_en) = 'herbs'), 1::bigint);
select pg_temp.expect('the other business keeps its own P AGFN', (select name_en from public.products where id = '00000000-0000-4000-7000-0000000000b1'), 'Apple B');

-- A spreadsheet brought back, all or none
select pg_temp.expect('two saved', pg_temp.run('1', pg_temp.import('[{"item_code":"P ON","name_en":"Onion","category_id":"00000000-0000-4000-8000-0000000000a1"},{"id":"00000000-0000-4000-7000-0000000000a1","item_code":"P AGFN","name_en":"Apple","unit_en":"40 LB","category_id":"00000000-0000-4000-8000-0000000000a1"}]')), '2');
select pg_temp.expect('the change kept', (pg_temp.product('P AGFN')).unit_en, '40 LB');
select pg_temp.refused('a file with one bad row', 'invalid', '1', pg_temp.import('[{"item_code":"P OK","name_en":"Fine","category_id":"00000000-0000-4000-8000-0000000000a1"},{"item_code":"","name_en":"Bad","category_id":"00000000-0000-4000-8000-0000000000a1"}]'));
select pg_temp.expect('nothing of it saved', (select count(*) from public.products where item_code = 'P OK'), 0::bigint);
select pg_temp.expect('each save in the audit log', (select count(*) from public.audit_log where business_id = '00000000-0000-4000-b000-00000000000a' and action in ('save_product', 'import_products')), 4::bigint);

-- A product's photo in two sizes
create function pg_temp.photo(product text, photo text, thumb text) returns text language sql as $$
  select format('select public.set_product_photo($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, %L, %L)', product, photo, thumb)
$$;
update public.products set photo_path = '00000000-0000-4000-b000-00000000000a/old.webp' where id = '00000000-0000-4000-7000-0000000000a1';
select pg_temp.refused('billing sets a photo', 'not_allowed', '2', pg_temp.photo('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a/x-large.webp', '00000000-0000-4000-b000-00000000000a/x-thumb.webp'));
select pg_temp.refused('a file in another business''s folder', 'invalid', '1', pg_temp.photo('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000b/x-large.webp', '00000000-0000-4000-b000-00000000000a/x-thumb.webp'));
select pg_temp.refused('one size without the other', 'invalid', '1', pg_temp.photo('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a/x-large.webp', null));
select pg_temp.refused('another business''s product', 'not_allowed', '1', pg_temp.photo('00000000-0000-4000-7000-0000000000b1', '00000000-0000-4000-b000-00000000000a/x-large.webp', '00000000-0000-4000-b000-00000000000a/x-thumb.webp'));
select pg_temp.expect('it gives back the photo it replaced', pg_temp.run('1', pg_temp.photo('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a/x-large.webp', '00000000-0000-4000-b000-00000000000a/x-thumb.webp'))::jsonb, '{"photo": "00000000-0000-4000-b000-00000000000a/old.webp", "thumb": null}'::jsonb);
select pg_temp.expect('both sizes kept', (select row(photo_path, thumb_path)::text from public.products where id = '00000000-0000-4000-7000-0000000000a1'), '(00000000-0000-4000-b000-00000000000a/x-large.webp,00000000-0000-4000-b000-00000000000a/x-thumb.webp)');
select pg_temp.run('1', pg_temp.photo('00000000-0000-4000-7000-0000000000a1', null, null));
select pg_temp.expect('taken off', (select photo_path from public.products where id = '00000000-0000-4000-7000-0000000000a1'), null::text);

do $$ declare who text; name text; begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach name in array array['public.save_product(uuid, text, uuid, jsonb)', 'public.import_products(uuid, text, uuid, jsonb)', 'private.put_product(uuid, jsonb)', 'private.category_named(uuid, text)', 'public.set_product_photo(uuid, text, uuid, uuid, text, text)'] loop
      if has_function_privilege(who, name, 'execute') then raise exception 'FAILED: % may call %', who, name; end if;
    end loop;
  end loop;
end $$;

select 'products: all passed' as result;
rollback;
