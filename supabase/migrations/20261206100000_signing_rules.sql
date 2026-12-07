-- How an invoice is signed, set by each business (owner, 2026-12-06), a client or a location
-- answering for itself where the office says so:
--   arrival:      the question before the signature: the four set answers ('presets'), the
--                 business's own list of reasons ('reasons'), or none, straight to the signature ('none').
--   reasons:      that list. A client's or a location's own list replaces the business's.
--   checkItems:   whether the items may be checked one by one.
--   problemTypes: the business's only: whether a line not ticked says short, damaged or refused
--                 with its reason; when not, it is kept as "not ticked", and changes nothing.
-- A key left out is the next level's answer: location, then client, then business, then the
-- app's (today's behavior: presets, no reasons, items checked, problem types shown).
-- A reason picked counts as delivered in full, and the signed copy names it. Every signature may
-- carry a comment, printed on the signed copy.
-- A name typed on the business's device is never an authorized signer: only the office adds one.
-- A signature taken on the business's device is told to the location's people.
-- The settings save and the delivery save change from their live definitions, by exact text, once.

alter table public.businesses add column signing jsonb not null default '{}' check (jsonb_typeof(signing) = 'object');
alter table public.clients add column signing jsonb not null default '{}' check (jsonb_typeof(signing) = 'object');
alter table public.locations add column signing jsonb not null default '{}' check (jsonb_typeof(signing) = 'object');
grant select (signing) on public.businesses, public.clients, public.locations to authenticated;

alter table public.deliveries add column reason text check (char_length(reason) between 1 and 60);
alter table public.deliveries add column comment text check (char_length(comment) between 1 and 280);
grant select (reason, comment) on public.deliveries to authenticated;

alter table public.deliveries drop constraint deliveries_outcome_check;
alter table public.deliveries add constraint deliveries_outcome_check
  check (outcome = any (array['all_received', 'exceptions', 'not_checked', 'signed_on_paper', 'signed_early', 'signed']));
alter table public.delivery_items drop constraint delivery_items_problem_check;
alter table public.delivery_items add constraint delivery_items_problem_check
  check (problem = any (array['short', 'damaged', 'refused', 'unticked']));

-- The rules in force at a location.
create function private.signing_rules(p_location uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'arrival', coalesce(l.signing ->> 'arrival', c.signing ->> 'arrival', b.signing ->> 'arrival', 'presets'),
    'reasons', coalesce(l.signing -> 'reasons', c.signing -> 'reasons', b.signing -> 'reasons', '[]'::jsonb),
    'checkItems', coalesce((l.signing ->> 'checkItems')::boolean, (c.signing ->> 'checkItems')::boolean, (b.signing ->> 'checkItems')::boolean, true),
    'problemTypes', coalesce((b.signing ->> 'problemTypes')::boolean, true))
  from public.locations l
  join public.clients c on c.id = l.client_id
  join public.businesses b on b.id = l.business_id
  where l.id = p_location
$$;
revoke execute on function private.signing_rules(uuid) from public, anon, authenticated;

-- What a signing answer may hold, at any level.
create function private.signing_valid(p_signing jsonb) returns boolean language sql immutable set search_path = '' as $$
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
        where jsonb_typeof(r) <> 'string' or char_length(trim(r #>> '{}')) not between 1 and 60
      )))
$$;
revoke execute on function private.signing_valid(jsonb) from public, anon, authenticated;

-- A client's or a location's own answers; a key left out is the level above's.
create function public.save_signing_choices(p_user uuid, p_via text, p_business uuid, p_client uuid, p_location uuid, p_signing jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
begin
  if not private.signing_valid(p_signing) or p_signing ? 'problemTypes' then raise exception 'invalid' using errcode = 'P0001'; end if;
  if p_location is null then
    update public.clients c set signing = p_signing where c.id = p_client and c.business_id = p_business;
  else
    update public.locations l set signing = p_signing where l.id = p_location and l.client_id = p_client and l.business_id = p_business;
  end if;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_signing_choices', case when p_location is null then 'client' else 'location' end, coalesce(p_location, p_client),
    jsonb_build_object('signing', p_signing));
end;
$$;
revoke execute on function public.save_signing_choices(uuid, text, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_signing_choices(uuid, text, uuid, uuid, uuid, jsonb) to service_role;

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

-- The business's signing answers.
select private.rewrite_function('public', 'save_business_settings',
  $old$'printers.automatic', 'signing.clientSigns',$old$,
  $new$'printers.automatic', 'signing.clientSigns', 'signing.arrival', 'signing.reasons', 'signing.checkItems', 'signing.problemTypes',$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$    client_signing = coalesce((p_values ->> 'signing.clientSigns')::boolean, b.client_signing),$old$,
  $new$    client_signing = coalesce((p_values ->> 'signing.clientSigns')::boolean, b.client_signing),
    signing = b.signing
      || case when p_values ? 'signing.arrival' then jsonb_build_object('arrival', p_values -> 'signing.arrival') else '{}' end
      || case when p_values ? 'signing.reasons' then jsonb_build_object('reasons', p_values -> 'signing.reasons') else '{}' end
      || case when p_values ? 'signing.checkItems' then jsonb_build_object('checkItems', p_values -> 'signing.checkItems') else '{}' end
      || case when p_values ? 'signing.problemTypes' then jsonb_build_object('problemTypes', p_values -> 'signing.problemTypes') else '{}' end,$new$);

-- The delivery save: the reason and the comment.
select private.rewrite_function('public', 'record_delivery',
  $old$  signed_for jsonb;
  made uuid;$old$,
  $new$  signed_for jsonb;
  made uuid;
  rules jsonb;
  said_reason text := nullif(trim(p_delivery ->> 'reason'), '');
  said_comment text := nullif(trim(p_delivery ->> 'comment'), '');
  said_check text := p_delivery ->> 'check_mode';$new$);

-- What the location's signing allows, checked again here whatever the screen showed.
select private.rewrite_function('public', 'record_delivery',
  $old$  if outcome = 'signed_early' and under_early then raise exception 'not_allowed' using errcode = 'P0001'; end if;$old$,
  $new$  if outcome = 'signed_early' and under_early then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  rules := private.signing_rules(place.id);
  if char_length(said_comment) > 280 then raise exception 'invalid' using errcode = 'P0001'; end if;
  -- The four set answers only where the business asks them; the office's mark under an earlier
  -- signature says "not checked" anywhere.
  if (outcome = 'signed_early' or (outcome = 'not_checked' and not under_early)) and rules ->> 'arrival' <> 'presets' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  -- Everything arrived: a set answer, or every item ticked.
  if outcome = 'all_received' and rules ->> 'arrival' <> 'presets'
    and not ((rules ->> 'checkItems')::boolean and said_check in ('one_by_one', 'select_all')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if outcome = 'exceptions' and not (rules ->> 'checkItems')::boolean then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Signed: with one of the location's reasons, or with none where it has none to pick.
  if outcome = 'signed' then
    if rules ->> 'arrival' = 'presets' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if said_reason is null then
      if rules ->> 'arrival' = 'reasons' and jsonb_array_length(rules -> 'reasons') > 0 then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    elsif rules ->> 'arrival' <> 'reasons' or not (rules -> 'reasons') ? said_reason then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
  elsif said_reason is not null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  -- Short, damaged or refused only where the business shows them; else only "not ticked".
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_delivery -> 'items', '[]'::jsonb)) i
    where ((i ->> 'problem') = 'unticked') = (rules ->> 'problemTypes')::boolean
  ) then raise exception 'not_allowed' using errcode = 'P0001'; end if;$new$);

-- A name typed on the business's device: never an authorized signer, and never one already on the list.
select private.rewrite_function('public', 'record_delivery',
  $old$      where c.location_id = place.id and c.active and lower(trim(c.name)) = lower(signer_name) limit 1;$old$,
  $new$      where c.location_id = place.id and c.active and not c.approved_signer and lower(trim(c.name)) = lower(signer_name) limit 1;$new$);

select private.rewrite_function('public', 'record_delivery',
  $old$        values (place.business_id, place.id, signer_name, 'receives', true, true, signer_email) returning id into signer;$old$,
  $new$        values (place.business_id, place.id, signer_name, 'receives', false, true, signer_email) returning id into signer;$new$);

-- Signed on the business's device: the location's people are told, whatever the signer is told.
select private.rewrite_function('public', 'record_delivery',
  $old$    elsif signer is not null then
      signed_for := jsonb_build_object('contact', signer);
    end if;
  end if;$old$,
  $new$    elsif signer is not null then
      signed_for := jsonb_build_object('contact', signer);
    end if;
    if who.client_id is null then
      signed_for := coalesce(signed_for, '{}'::jsonb) || jsonb_build_object('others', true, 'name', signer_name);
    end if;
  end if;$new$);

select private.rewrite_function('public', 'record_delivery',
  $old$    recorded_by, signed_at, submit_key, by_client
  ) values ($old$,
  $new$    recorded_by, signed_at, submit_key, by_client, reason, comment
  ) values ($new$);

select private.rewrite_function('public', 'record_delivery',
  $old$    who.id, least((p_delivery ->> 'signed_at')::timestamptz, now()), p_submit_key, who.client_id is not null
  ) returning id into made;$old$,
  $new$    who.id, least((p_delivery ->> 'signed_at')::timestamptz, now()), p_submit_key, who.client_id is not null, said_reason, said_comment
  ) returning id into made;$new$);

drop function private.rewrite_function(text, text, text, text);
