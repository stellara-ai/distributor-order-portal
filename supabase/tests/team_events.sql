-- The team's and the account's steps are queued to tell whoever manages them, with no order; a
-- customer's people and a save that leaves a role as it was tell no one; a step the database does
-- not name is refused. Invented data, undone at the end.
--   npx supabase db query --remote -f supabase/tests/team_events.sql
begin;

insert into auth.users (id, email) select ('00000000-0000-4000-a000-00000000000' || n)::uuid, n || '@test.invalid' from generate_series(1, 3) n;
insert into public.businesses (id, name) values ('00000000-0000-4000-b000-00000000000a', 'A');
insert into public.clients (id, business_id, name) values ('00000000-0000-4000-c000-0000000000a1', '00000000-0000-4000-b000-00000000000a', 'A1');
-- 1 Administrador, 2 the ready-made delivery person, 3 one of the client's people.
insert into public.memberships (id, business_id, user_id, role_id, client_id, all_locations, name, email) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000001', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'admin'), null, false, 'Office', '1@x.x'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000002', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver'), null, false, 'Driver', '2@x.x'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-000000000003', (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer'), '00000000-0000-4000-c000-0000000000a1', true, 'Chef', '3@x.x');

create function pg_temp.expect(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception 'FAILED %: got %, wanted %', what, got, wanted; end if; end $$;
create function pg_temp.refusal(statement text) returns text language plpgsql as $$
begin execute statement; return 'done'; exception when others then return sqlerrm; end $$;

do $$
declare
  office uuid := '00000000-0000-4000-a000-000000000001';
  business uuid := '00000000-0000-4000-b000-00000000000a';
  driver uuid := '00000000-0000-4000-e000-000000000002';
  driver_role uuid := (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'driver');
  billing_role uuid := (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'billing');
  view_role uuid := (select r.id from public.roles r where r.business_id = '00000000-0000-4000-b000-00000000000a' and r.ready = 'customer_view');
  made uuid;
begin
  set local role service_role;
  -- Saved as it was: nothing to tell.
  perform public.set_member_role(office, 'test', business, driver, driver_role);
  -- A customer's person: managed under Clients, tells no one.
  perform public.set_member_role(office, 'test', business, '00000000-0000-4000-e000-000000000003', view_role);
  perform public.set_member_role(office, 'test', business, driver, billing_role);
  made := public.save_role(office, 'test', business, null, 'Helper', null, array['orders.edit']);
  perform public.remove_role(office, 'test', business, made);
  perform public.change_member(office, 'test', business, driver, billing_role, 'Driver', '', true);
  reset role;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (business, null, 'test', 'replace_business_secret', 'business', business, jsonb_build_object('kind', 'votel_api_key'));

  perform pg_temp.expect('each step queued once, with no order',
    (select string_agg(e.event || ' ' || (e.details ->> 'action'), ', ' order by e.id) from public.notification_events e where e.business_id = business and e.order_id is null),
    'person_role_changed set_member_role, role_changed save_role, role_changed remove_role, team_member_removed remove_member, account_key_changed replace_business_secret');
  perform pg_temp.expect('a person''s new role and the one before',
    (select (e.details ->> 'role') || ' ' || (e.details ->> 'was_role') from public.notification_events e where e.business_id = business and e.event = 'person_role_changed'),
    billing_role::text || ' ' || driver_role::text);
  perform pg_temp.expect('a removed role keeps its name',
    (select e.details ->> 'name' from public.notification_events e where e.business_id = business and e.details ->> 'action' = 'remove_role'), 'Helper');
  perform pg_temp.expect('who did it',
    (select count(*) from public.notification_events e join public.memberships m on m.id = e.actor_membership_id where e.business_id = business and m.name = 'Office'), 4::bigint);

  perform pg_temp.expect('a step the database does not name is refused',
    pg_temp.refusal(format('insert into public.audit_log (business_id, via, action, entity, entity_id) values (%L, %L, %L, %L, %L)', business, 'test', 'made_up_step', 'business', business)) like '%audit_log_action_named%', true);
end $$;

select 'team_events: all passed' as result;
rollback;
