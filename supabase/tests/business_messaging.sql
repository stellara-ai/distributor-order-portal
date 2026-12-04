-- Each business's messaging settings and keys: only Stellara's staff set them, a business's office
-- reads its own row and never a key, and the audit log never holds a key. Invented data, undone at
-- the end.
--   npx supabase db query --remote -f supabase/tests/business_messaging.sql
begin;

insert into auth.users (id, email)
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 3) n;
insert into public.businesses (id, name) values
  ('00000000-0000-4000-b000-00000000000a', 'Business A'), ('00000000-0000-4000-b000-00000000000b', 'Business B');
-- 1 Stellara staff, 2 Administrador of A, 3 Administrador of B.
insert into public.platform_owners (user_id) values ('00000000-0000-4000-a000-000000000001');
insert into public.memberships (business_id, user_id, role_id, name, email) values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), 'Office A', '2@test.invalid'),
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
-- Reads as a signed-in person, through row-level security.
create function pg_temp.as_person(person text, statement text) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || person, 'role', 'authenticated')::text, true);
  set local role authenticated;
  execute statement into result;
  reset role;
  return result;
end $$;

create function pg_temp.settings(number text) returns text language sql as $$
  select format('select public.set_business_messaging($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', ''votel'', %L, %L, ''portal@a.test'', ''Business A'', ''support@a.test'')',
    '{"account_id": "acct-a", "sms_channel_id": "ch-sms"}', number)
$$;
create function pg_temp.secret(kind text, value text) returns text language sql as $$
  select format('select public.set_business_secret($who, ''test'', ''00000000-0000-4000-b000-00000000000a'', %L, %L)', kind, value)
$$;

-- Who may not
select pg_temp.refused('a business''s own office sets its messaging', 'not_allowed', '2', pg_temp.settings('+17865550100'));
select pg_temp.refused('another business sets them', 'not_allowed', '3', pg_temp.settings('+17865550100'));
select pg_temp.refused('a business''s own office sets a key', 'not_allowed', '2', pg_temp.secret('votel_api_key', 'sk_test_value_1'));
select pg_temp.refused('an unknown kind of key', 'invalid', '1', pg_temp.secret('stripe_key', 'sk_test_value_1'));
select pg_temp.refused('a key too short', 'invalid', '1', pg_temp.secret('votel_api_key', 'short'));
select pg_temp.refused('an email webhook that is not https', 'invalid', '1', pg_temp.secret('votel_email_webhook', 'http://hooks.example.com/w/1'));

-- Stellara sets them
select pg_temp.run('1', pg_temp.settings('+17865550100'));
select pg_temp.expect('the number kept', (select sending_number from public.business_messaging where business_id = '00000000-0000-4000-b000-00000000000a'), '+17865550100');
select pg_temp.expect('the provider settings kept', (select provider_settings ->> 'sms_channel_id' from public.business_messaging where business_id = '00000000-0000-4000-b000-00000000000a'), 'ch-sms');
select pg_temp.run('1', pg_temp.secret('votel_api_key', 'sk_test_value_1'));
select pg_temp.run('1', pg_temp.secret('votel_api_key', 'sk_test_value_2'));
select pg_temp.expect('the server reads the latest key', pg_temp.run('1', 'select public.business_secret(''00000000-0000-4000-b000-00000000000a'', ''votel_api_key'')'), 'sk_test_value_2');
select pg_temp.expect('one key, replaced, not two', (select count(*) from vault.secrets where name = 'business/00000000-0000-4000-b000-00000000000a/votel_api_key'), 1::bigint);
select pg_temp.expect('which keys exist', pg_temp.run('1', 'select string_agg(kind || ''='' || present, '','' order by kind) from public.business_secrets_present(''00000000-0000-4000-b000-00000000000a'')'),
  'google_places_key=false,votel_api_key=true,votel_email_webhook=false,votel_webhook_secret=false');
select pg_temp.run('1', pg_temp.secret('votel_email_webhook', 'https://hooks.example.com/w/1'));
select pg_temp.expect('the email webhook kept', pg_temp.run('1', 'select public.business_secret(''00000000-0000-4000-b000-00000000000a'', ''votel_email_webhook'')'), 'https://hooks.example.com/w/1');
select pg_temp.expect('no key for another business', pg_temp.run('1', 'select public.business_secret(''00000000-0000-4000-b000-00000000000b'', ''votel_api_key'')'), null::text);

-- The audit log says what changed, never a key
select pg_temp.expect('a key added, then replaced', (select string_agg(action, ',' order by id) from public.audit_log where business_id = '00000000-0000-4000-b000-00000000000a' and action like '%business_secret'), 'add_business_secret,replace_business_secret,add_business_secret');
select pg_temp.expect('no key in the audit log', (select count(*) from public.audit_log where details::text like '%sk_test_value%'), 0::bigint);

-- Health: reset by a change, set by a check
select pg_temp.run('1', 'select public.record_messaging_health(''00000000-0000-4000-b000-00000000000a'', ''ok'', null)');
select pg_temp.expect('the keys worked', (select health from public.business_messaging where business_id = '00000000-0000-4000-b000-00000000000a'), 'ok');
select pg_temp.run('1', pg_temp.secret('votel_api_key', 'sk_test_value_3'));
select pg_temp.expect('a new key is untested', (select health from public.business_messaging where business_id = '00000000-0000-4000-b000-00000000000a'), 'unknown');

-- Signed-in people: the office reads its own row only, and no key at all
select pg_temp.expect('A''s office reads its row', pg_temp.as_person('2', 'select count(*)::text from public.business_messaging'), '1');
select pg_temp.expect('B''s office reads none of A''s', pg_temp.as_person('3', 'select count(*)::text from public.business_messaging'), '0');
do $$
begin
  perform pg_temp.as_person('2', 'select public.business_secret(''00000000-0000-4000-b000-00000000000a'', ''votel_api_key'')');
  raise exception 'FAILED a signed-in person read a key';
exception when insufficient_privilege then reset role;
end $$;

select 'business_messaging: all passed' as result;
rollback;
