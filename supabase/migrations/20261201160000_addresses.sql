-- Addresses checked against Google (decided 2026-11-30): the business's address, a client's billing
-- address and each location's address. On saving, the office sees Google's form of what it typed
-- and picks it or keeps its own; or it finds a place by name. The lines stay the address of record,
-- as invoices and drivers read them; beside them, the checked parts (Google's place id, street,
-- unit, city, state, ZIP, country). No coordinates: Google's terms allow keeping them 30 days at
-- most. An address kept as typed has lines and no checked parts. And a day's lookups, counted so a
-- month stays inside Google's free amounts.
--
-- The three saving functions keep their bodies; only the lines named here change, rewritten from
-- each function as it is in the database, and the migration stops if any is not where expected.
-- Each takes the checked parts as a last argument with a default, so a caller that does not send
-- it (the function deployed before this) still works and leaves the address unchecked.

-- What a checked address must hold; the server checks the rest of its shape.
create function private.address_place_ok(p_place jsonb)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_place is null or (
    jsonb_typeof(p_place) = 'object'
    and jsonb_typeof(p_place -> 'placeId') = 'string'
    and jsonb_typeof(p_place -> 'street') = 'string'
    and jsonb_typeof(p_place -> 'city') = 'string'
    and not (p_place ? 'lat' or p_place ? 'lng')
    and pg_column_size(p_place) < 4000
  )
$$;

alter table public.businesses add column address_place jsonb check (private.address_place_ok(address_place));
alter table public.clients add column billing_address_place jsonb check (private.address_place_ok(billing_address_place));
alter table public.locations add column address_place jsonb check (private.address_place_ok(address_place));

-- ---------------------------------------------------------------------------
-- Saving them
-- ---------------------------------------------------------------------------

-- Rewrites one line of a function as it is in the database; stops if the line is not there exactly
-- once. Made here and dropped at the end, as in the earlier migrations that used it.
create function private.rewrite_function(p_name text, p_old text, p_new text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = p_name;
  if definition is null then raise exception 'Function % not found', p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function % does not hold the expected text exactly once', p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

-- A client's billing address: the lines, and the checked parts or null.
select private.rewrite_function('save_client',
  'p_language text, p_active boolean)',
  'p_language text, p_active boolean, p_billing_place jsonb DEFAULT NULL::jsonb)');
drop function public.save_client(uuid, text, uuid, uuid, text, text[], text, boolean);
select private.rewrite_function('save_client',
  'insert into public.clients (business_id, name, billing_address, document_language, active)
    values (p_business, trim(p_name), p_billing, p_language, p_active)',
  'insert into public.clients (business_id, name, billing_address, billing_address_place, document_language, active)
    values (p_business, trim(p_name), p_billing, p_billing_place, p_language, p_active)');
select private.rewrite_function('save_client',
  'set name = trim(p_name), billing_address = p_billing,',
  'set name = trim(p_name), billing_address = p_billing, billing_address_place = p_billing_place,');

-- A location's address: the lines, and the checked parts or null.
select private.rewrite_function('save_location',
  'p_email text, p_notify text[])',
  'p_email text, p_notify text[], p_address_place jsonb DEFAULT NULL::jsonb)');
drop function public.save_location(uuid, text, uuid, uuid, uuid, text, text[], boolean, text, text, text[]);
select private.rewrite_function('save_location',
  'insert into public.locations (business_id, client_id, name, address, active)
    values (p_business, p_client, trim(p_name), p_address, p_active)',
  'insert into public.locations (business_id, client_id, name, address, address_place, active)
    values (p_business, p_client, trim(p_name), p_address, p_address_place, p_active)');
select private.rewrite_function('save_location',
  'set name = trim(p_name), address = p_address,',
  'set name = trim(p_name), address = p_address, address_place = p_address_place,');

-- The business's address: a setting of its own, saved in the same call as the lines; null clears it.
select private.rewrite_function('save_business_settings',
  '''business.name'', ''business.address'',',
  '''business.name'', ''business.address'', ''business.addressPlace'',');
select private.rewrite_function('save_business_settings',
  '    phone = coalesce(p_values ->> ''business.phone'', b.phone),',
  '    address_place = case when p_values ? ''business.addressPlace'' then nullif(p_values -> ''business.addressPlace'', ''null''::jsonb) else b.address_place end,
    phone = coalesce(p_values ->> ''business.phone'', b.phone),');

drop function private.rewrite_function(text, text, text);

revoke execute on function
  public.save_client(uuid, text, uuid, uuid, text, text[], text, boolean, jsonb),
  public.save_location(uuid, text, uuid, uuid, uuid, text, text[], boolean, text, text, text[], jsonb)
from public, anon, authenticated;
grant execute on function
  public.save_client(uuid, text, uuid, uuid, text, text[], text, boolean, jsonb),
  public.save_location(uuid, text, uuid, uuid, uuid, text, text[], boolean, text, text, text[], jsonb)
to service_role;

-- ---------------------------------------------------------------------------
-- A day's lookups
-- ---------------------------------------------------------------------------

-- Counted per business so each one's use shows; capped across all of them, since one Google key
-- serves every business. Only the server reads or writes it.
create table public.address_lookups (
  business_id uuid not null references public.businesses (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('suggest', 'pick', 'check')),
  count integer not null default 0 check (count >= 0),
  primary key (business_id, day, kind)
);
alter table public.address_lookups enable row level security;

-- One more lookup of that kind today, unless today's cap is reached: 300 typing requests and 300
-- picks (under Google's 10,000 free a month each), 160 checks (under its 5,000 free a month).
-- Whoever may change clients or the business's details may look an address up.
create function public.take_address_lookup(p_user uuid, p_business uuid, p_kind text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  today date := (now() at time zone 'utc')::date;
  cap integer := 300;
begin
  if not (private.can(p_user, p_business, 'clients.manage') or private.can(p_user, p_business, 'settings.manage')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_kind not in ('suggest', 'pick', 'check') then raise exception 'invalid' using errcode = 'P0001'; end if;
  if p_kind = 'check' then cap := 160; end if;
  if (select coalesce(sum(l.count), 0) from public.address_lookups l where l.day = today and l.kind = p_kind) >= cap then
    return false;
  end if;
  insert into public.address_lookups (business_id, day, kind, count) values (p_business, today, p_kind, 1)
  on conflict (business_id, day, kind) do update set count = public.address_lookups.count + 1;
  return true;
end;
$$;
revoke execute on function public.take_address_lookup(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.take_address_lookup(uuid, uuid, text) to service_role;
