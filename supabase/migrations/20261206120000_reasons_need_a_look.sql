-- Each signing reason says what it means for the office (owner, 2026-12-06): All good, or Needs a
-- look. A reason was a name alone; it is now {name, needsLook}, the business choosing one of the two
-- whenever it adds a reason. Either way the delivery counts as in full. A signature with a reason
-- that needs a look leaves the office an alert ('needs_look'), shown as a tag on the order and
-- found by a filter, until someone in the office marks it handled. Customers never see it: the
-- office's alerts are the office's alone.
-- record_delivery changes from its live definition, by exact text, once.

-- A name alone, from before, is All good.
update public.businesses b set signing = jsonb_set(b.signing, '{reasons}',
  (select coalesce(jsonb_agg(case when jsonb_typeof(r) = 'string' then jsonb_build_object('name', r #>> '{}', 'needsLook', false) else r end), '[]'::jsonb)
   from jsonb_array_elements(b.signing -> 'reasons') r))
where jsonb_typeof(b.signing -> 'reasons') = 'array';
update public.clients c set signing = jsonb_set(c.signing, '{reasons}',
  (select coalesce(jsonb_agg(case when jsonb_typeof(r) = 'string' then jsonb_build_object('name', r #>> '{}', 'needsLook', false) else r end), '[]'::jsonb)
   from jsonb_array_elements(c.signing -> 'reasons') r))
where jsonb_typeof(c.signing -> 'reasons') = 'array';
update public.locations l set signing = jsonb_set(l.signing, '{reasons}',
  (select coalesce(jsonb_agg(case when jsonb_typeof(r) = 'string' then jsonb_build_object('name', r #>> '{}', 'needsLook', false) else r end), '[]'::jsonb)
   from jsonb_array_elements(l.signing -> 'reasons') r))
where jsonb_typeof(l.signing -> 'reasons') = 'array';

-- What a signing answer may hold, at any level: each reason a name and what it means.
create or replace function private.signing_valid(p_signing jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_signing) = 'object'
    and not exists (select 1 from jsonb_object_keys(p_signing) k where k not in ('arrival', 'reasons', 'checkItems', 'problemTypes'))
    and (not p_signing ? 'arrival' or p_signing ->> 'arrival' in ('presets', 'reasons', 'none'))
    and (not p_signing ? 'checkItems' or jsonb_typeof(p_signing -> 'checkItems') = 'boolean')
    and (not p_signing ? 'problemTypes' or jsonb_typeof(p_signing -> 'problemTypes') = 'boolean')
    and (not p_signing ? 'reasons' or (
      jsonb_typeof(p_signing -> 'reasons') = 'array'
      and jsonb_array_length(p_signing -> 'reasons') <= 12
      and not exists (
        select 1 from jsonb_array_elements(p_signing -> 'reasons') r
        where jsonb_typeof(r) <> 'object'
          or exists (select 1 from jsonb_object_keys(r) k where k not in ('name', 'needsLook'))
          or jsonb_typeof(r -> 'name') is distinct from 'string'
          or jsonb_typeof(r -> 'needsLook') is distinct from 'boolean'
          or char_length(trim(r ->> 'name')) not between 1 and 60
      )))
$$;
revoke execute on function private.signing_valid(jsonb) from public, anon, authenticated;
grant execute on function private.signing_valid(jsonb) to service_role;

alter table public.office_alerts drop constraint office_alerts_kind_check;
alter table public.office_alerts add constraint office_alerts_kind_check
  check (kind = any (array['new_signer', 'not_checked', 'delivery_problems', 'print_failed', 'needs_look']));

create function private.rewrite_function(p_schema text, p_name text, p_old text, p_new text) returns void language plpgsql as $$
declare definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = p_schema and p.proname = p_name;
  if definition is null then raise exception 'Function %.% not found', p_schema, p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function %.% does not hold the expected text exactly once', p_schema, p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

-- The reason is found by its name; whether it needs a look is the business's word for it.
select private.rewrite_function('public', 'record_delivery',
  $old$    elsif rules ->> 'arrival' <> 'reasons' or not (rules -> 'reasons') ? said_reason then$old$,
  $new$    elsif rules ->> 'arrival' <> 'reasons' or not exists (select 1 from jsonb_array_elements(rules -> 'reasons') r where r ->> 'name' = said_reason) then$new$);
select private.rewrite_function('public', 'record_delivery',
  $old$  from (values ('new_signer', new_signer), ('not_checked', outcome = 'not_checked'), ('delivery_problems', outcome = 'exceptions')) as k(kind, applies)$old$,
  $new$  from (values ('new_signer', new_signer), ('not_checked', outcome = 'not_checked'), ('delivery_problems', outcome = 'exceptions'),
    ('needs_look', said_reason is not null and exists (
      select 1 from jsonb_array_elements(rules -> 'reasons') r where r ->> 'name' = said_reason and (r ->> 'needsLook')::boolean))) as k(kind, applies)$new$);

-- Found by More filters: orders with something still to look at.
select private.rewrite_function('public', 'search_orders',
  $old$      and (p_has is null or not ('note' = any (p_has)) or coalesce(o.note, '') <> '')$old$,
  $new$      and (p_has is null or not ('note' = any (p_has)) or coalesce(o.note, '') <> '')
      and (p_has is null or not ('needs_look' = any (p_has)) or exists (
        select 1 from public.office_alerts a where a.order_id = o.id and a.kind = 'needs_look' and a.resolved_at is null))$new$);

drop function private.rewrite_function(text, text, text, text);

-- The office marks what needed a look handled: who and when are kept. Again, or once already
-- handled, changes nothing.
create function public.handle_look(p_user uuid, p_via text, p_business uuid, p_reference text)
returns void language plpgsql set search_path = '' as $$
declare
  who uuid := private.require(p_user, p_business, 'orders.edit');
  o public.orders;
begin
  select * into o from public.orders x where x.business_id = p_business and x.reference = p_reference;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.office_alerts a set resolved_at = now(), resolved_by = who
  where a.business_id = p_business and a.order_id = o.id and a.kind = 'needs_look' and a.resolved_at is null;
  if found then
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (p_business, who, p_via, 'handle_look', 'order', o.id, jsonb_build_object('reference', o.reference));
  end if;
end;
$$;
revoke execute on function public.handle_look(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.handle_look(uuid, text, uuid, text) to service_role;
