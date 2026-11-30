-- Generating product photos: who may ask, one request at a time, the photo taken at once or kept on
-- Keep, Undo and Discard, the 5-minute limit, and who reads the requests. Invented data, undone at the end.
--   npx supabase db query --remote -f supabase/tests/photo_generation.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 3) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
-- 1 Administrador of A, 2 Facturación of A (no "Products"), 3 Administrador of B.
insert into public.memberships (id, business_id, user_id, role_id, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), 'Office', '1@test.invalid'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'billing'), 'Billing', '2@test.invalid'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), 'Office B', '3@test.invalid');
insert into public.categories (id, business_id, name_en, name_es) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'Produce', 'Frutas');
insert into public.products (id, business_id, category_id, item_code, name_en, name_es, photo_path, thumb_path) values
  ('00000000-0000-4000-7000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'P NONE', 'No photo', 'Sin foto', null, null),
  ('00000000-0000-4000-7000-0000000000a2', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'P HAS', 'Has photo', 'Con foto', '00000000-0000-4000-b000-00000000000a/old-large.webp', '00000000-0000-4000-b000-00000000000a/old-thumb.webp');
insert into private.photo_generators (business_id, endpoint) values ('00000000-0000-4000-b000-00000000000a', 'https://votel.test/hook');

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
create function pg_temp.ask(product text) returns text language sql as $$
  select format('select public.request_product_photo($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L)', product)
$$;
create function pg_temp.finish(request uuid) returns text language sql as $$
  select format('select public.finish_product_photo(%L, ''00000000-0000-4000-b000-00000000000a/new-large.webp'', ''00000000-0000-4000-b000-00000000000a/new-thumb.webp'')', request)
$$;
create function pg_temp.answer(request uuid, given text) returns text language sql as $$
  select format('select public.answer_product_photo($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, %L)', request, given)
$$;

-- Who may ask
select pg_temp.refused('billing asks for a photo', 'not_allowed', '2', pg_temp.ask('00000000-0000-4000-7000-0000000000a1'));
select pg_temp.refused('another business asks', 'not_allowed', '3', pg_temp.ask('00000000-0000-4000-7000-0000000000a1'));

-- A product without a photo takes it at once; Undo puts it back
create temp table asked (product text primary key, request uuid);
insert into asked select 'none', (pg_temp.run('1', pg_temp.ask('00000000-0000-4000-7000-0000000000a1'))::jsonb ->> 'id')::uuid;
select pg_temp.expect('asking again starts nothing new', pg_temp.run('1', pg_temp.ask('00000000-0000-4000-7000-0000000000a1'))::jsonb, jsonb_build_object('id', (select request from asked where product = 'none'), 'started', false));
select pg_temp.expect('taken at once', pg_temp.run('1', pg_temp.finish((select request from asked where product = 'none')))::jsonb ->> 'status', 'applied');
select pg_temp.expect('on the product', (select thumb_path from public.products where id = '00000000-0000-4000-7000-0000000000a1'), '00000000-0000-4000-b000-00000000000a/new-thumb.webp');
select pg_temp.refused('the same answer twice', 'closed', '1', pg_temp.finish((select request from asked where product = 'none')));
select pg_temp.expect('undo gives back the new files', pg_temp.run('1', pg_temp.answer((select request from asked where product = 'none'), 'undo'))::jsonb -> 'unused', '["00000000-0000-4000-b000-00000000000a/new-large.webp", "00000000-0000-4000-b000-00000000000a/new-thumb.webp"]'::jsonb);
select pg_temp.expect('and the product has none again', (select photo_path from public.products where id = '00000000-0000-4000-7000-0000000000a1'), null::text);

-- A product with a photo keeps it until Keep
insert into asked select 'has', (pg_temp.run('1', pg_temp.ask('00000000-0000-4000-7000-0000000000a2'))::jsonb ->> 'id')::uuid;
select pg_temp.expect('waits for Keep', pg_temp.run('1', pg_temp.finish((select request from asked where product = 'has')))::jsonb ->> 'status', 'ready');
select pg_temp.expect('the old photo stays meanwhile', (select photo_path from public.products where id = '00000000-0000-4000-7000-0000000000a2'), '00000000-0000-4000-b000-00000000000a/old-large.webp');
select pg_temp.refused('billing keeps it', 'not_allowed', '2', pg_temp.answer((select request from asked where product = 'has'), 'keep'));
select pg_temp.refused('undo of one not applied', 'closed', '1', pg_temp.answer((select request from asked where product = 'has'), 'undo'));
select pg_temp.expect('keep gives back the old files', pg_temp.run('1', pg_temp.answer((select request from asked where product = 'has'), 'keep'))::jsonb -> 'unused', '["00000000-0000-4000-b000-00000000000a/old-large.webp", "00000000-0000-4000-b000-00000000000a/old-thumb.webp"]'::jsonb);
select pg_temp.expect('and the product has the new one', (select photo_path from public.products where id = '00000000-0000-4000-7000-0000000000a2'), '00000000-0000-4000-b000-00000000000a/new-large.webp');

-- After 5 minutes a request fails, and an answer comes too late
insert into asked select 'late', (pg_temp.run('1', pg_temp.ask('00000000-0000-4000-7000-0000000000a1'))::jsonb ->> 'id')::uuid;
update public.product_photo_requests set created_at = now() - interval '6 minutes' where id = (select request from asked where product = 'late');
select pg_temp.refused('an answer after 5 minutes', 'closed', '1', pg_temp.finish((select request from asked where product = 'late')));
select pg_temp.expect('one expired', private.expire_photo_requests(), 1);
select pg_temp.expect('failed, to be told', (select row(status, told_at is null)::text from public.product_photo_requests where id = (select request from asked where product = 'late')), '(failed,t)');

-- Who reads the requests: counted as each person, through the row rules.
create function pg_temp.seen_by(person text) returns bigint language plpgsql as $$
declare seen bigint;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into seen from public.product_photo_requests;
  reset role;
  return seen;
end $$;
select pg_temp.expect('the office reads them', pg_temp.seen_by('1'), 3::bigint);
select pg_temp.expect('billing does not', pg_temp.seen_by('2'), 0::bigint);
select pg_temp.expect('nor another business', pg_temp.seen_by('3'), 0::bigint);

do $$ declare who text; name text; begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach name in array array['public.photo_generator(uuid)', 'public.request_product_photo(uuid, text, uuid, uuid)', 'public.finish_product_photo(uuid, text, text)', 'public.answer_product_photo(uuid, text, uuid, uuid, text)', 'public.fail_product_photo(uuid, boolean)'] loop
      if has_function_privilege(who, name, 'execute') then raise exception 'FAILED: % may call %', who, name; end if;
    end loop;
  end loop;
end $$;

select 'photo_generation: all passed' as result;
rollback;
