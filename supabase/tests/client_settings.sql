-- A client's and its locations' own settings: who may change them, a null putting the business's
-- back, and the business's Tell. Invented data, undone at the end.
--   npx supabase db query --remote -f supabase/tests/client_settings.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 3) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1');
insert into public.locations (id, business_id, client_id, name) values ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-c000-0000000000a1', 'Kitchen');
-- 1 Administrador of A, 2 Facturación of A (no "Clients"), 3 Administrador of B.
insert into public.memberships (business_id, user_id, role_id, name, email) values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), 'Office', '1@test.invalid'),
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'billing'), 'Billing', '2@test.invalid'),
  ('00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000b' and r.ready = 'admin'), 'Office B', '3@test.invalid');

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
create function pg_temp.client(signs text) returns text language sql as $$
  select format('select public.save_client_settings($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''00000000-0000-4000-c000-0000000000a1'', %s)', signs)
$$;

-- Who may not
select pg_temp.refused('billing changes a client', 'not_allowed', '2', pg_temp.client('false'));
select pg_temp.refused('another business changes a client', 'not_allowed', '3', pg_temp.client('false'));

-- The client's own answer, and the business's put back
select pg_temp.run('1', pg_temp.client('false'));
select pg_temp.expect('the client does not sign', (select client_signing from public.clients where id = '00000000-0000-4000-c000-0000000000a1'), false);
select pg_temp.run('1', pg_temp.client('null'));
select pg_temp.expect('as the business says again', (select client_signing from public.clients where id = '00000000-0000-4000-c000-0000000000a1'), null::boolean);

select pg_temp.run('1', 'select public.save_business_settings($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''{"notices.everyoneAtLocation": true}'', ''{}'')');
select pg_temp.expect('the business tells everyone', (select client_notify_everyone from public.businesses where id = '00000000-0000-4000-b000-00000000000a'), true);

do $$ declare who text; name text; begin
  foreach who in array array['anon', 'authenticated'] loop
    foreach name in array array['public.save_client_settings(uuid, text, uuid, uuid, boolean)'] loop
      if has_function_privilege(who, name, 'execute') then raise exception 'FAILED: % may call %', who, name; end if;
    end loop;
  end loop;
end $$;

select 'client_settings: all passed' as result;
rollback;
