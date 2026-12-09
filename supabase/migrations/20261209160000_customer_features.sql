-- What customers may use beyond placing an order, turned on or off by the business that serves them
-- (owner, 2026-12-09; core/customerFeatures.ts): favorites, reminders, a favorite's days ("ready to
-- send"), an order that sends on its own, the pictures view, and the suggestion to keep an order as a
-- favorite. A client may differ from the business. A key not kept is its default: on, except an order
-- that sends on its own. What a customer set up is kept while a feature is off.

alter table public.business_settings
  add column customer_features jsonb not null default '{}' check (jsonb_typeof(customer_features) = 'object');
alter table public.client_settings
  add column customer_features jsonb not null default '{}' check (jsonb_typeof(customer_features) = 'object');

-- Rewrites a function from its live definition, replacing text that must occur exactly once.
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

-- ---------------------------------------------------------------------------
-- The business's answers, saved with its other settings
-- ---------------------------------------------------------------------------

select private.rewrite_function('public', 'save_business_settings',
  $old$    'accountant.email'
  ];$old$,
  $new$    'accountant.email',
    'customers.favorites', 'customers.reminders', 'customers.schedules', 'customers.autoSend', 'customers.pictureView', 'customers.suggestFavorites'
  ];$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$    print_automatically = coalesce((p_values ->> 'printers.automatic')::boolean, s.print_automatically),$old$,
  $new$    print_automatically = coalesce((p_values ->> 'printers.automatic')::boolean, s.print_automatically),
    -- customers.favorites is kept as favorites; only true or false.
    customer_features = s.customer_features
      || coalesce((select jsonb_object_agg(substr(c.key, 11), c.value) from jsonb_each(p_values) c
                   where c.key like 'customers.%' and jsonb_typeof(c.value) = 'boolean'), '{}'),$new$);

drop function private.rewrite_function(text, text, text, text);

-- ---------------------------------------------------------------------------
-- A client's own answers; null puts the business's back
-- ---------------------------------------------------------------------------

create function public.save_client_features(p_user uuid, p_via text, p_business uuid, p_client uuid, p_features jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
  setting text;
  before jsonb;
begin
  if jsonb_typeof(p_features) <> 'object' then raise exception 'invalid' using errcode = 'P0001'; end if;
  for setting in select jsonb_object_keys(p_features) loop
    if not setting = any (array['favorites', 'reminders', 'schedules', 'autoSend', 'pictureView', 'suggestFavorites'])
      or jsonb_typeof(p_features -> setting) not in ('null', 'boolean')
    then raise exception 'invalid' using errcode = 'P0001'; end if;
  end loop;
  if not exists (select 1 from public.clients c where c.id = p_client and c.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select s.customer_features into before from public.client_settings s where s.client_id = p_client;
  insert into public.client_settings (client_id, business_id, customer_features)
  values (p_client, p_business, jsonb_strip_nulls(p_features))
  on conflict (client_id) do update set customer_features = jsonb_strip_nulls(public.client_settings.customer_features || p_features);

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'change_settings', 'client', p_client,
    jsonb_build_object('before', jsonb_build_object('customerFeatures', coalesce(before, '{}')), 'after', jsonb_build_object('customerFeatures', p_features)));
end;
$$;

-- ---------------------------------------------------------------------------
-- What is in force for a client's people: its own answer, else the business's, else the default;
-- a feature whose need is off is off too (as featuresInForce in core/customerFeatures.ts)
-- ---------------------------------------------------------------------------

create function private.customer_features(p_business uuid, p_client uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with chosen as (
    select '{"favorites": true, "reminders": true, "schedules": true, "autoSend": false, "pictureView": true, "suggestFavorites": true}'::jsonb
      || coalesce((select jsonb_strip_nulls(s.customer_features) from public.business_settings s where s.business_id = p_business), '{}')
      || coalesce((select jsonb_strip_nulls(s.customer_features) from public.client_settings s where s.client_id = p_client), '{}') as f
  ),
  on_ as (
    select f, (f ->> 'favorites')::boolean as favorites, (f ->> 'favorites')::boolean and (f ->> 'schedules')::boolean as schedules from chosen
  )
  select f || jsonb_build_object(
    'schedules', schedules,
    'autoSend', schedules and (f ->> 'autoSend')::boolean,
    'suggestFavorites', favorites and (f ->> 'suggestFavorites')::boolean)
  from on_
$$;

-- For the customer's screens: a location the person orders for, or one of the business's own office
-- seeing it as a customer. Null otherwise.
create function public.location_features(p_location uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select private.customer_features(l.business_id, l.client_id)
  from public.locations l
  where l.id = p_location
    and (l.id in (select private.my_locations()) or l.business_id in (select private.my_businesses(array['admin'])))
$$;

-- For the server's notices: each of these locations' features.
create function public.features_at(p_locations uuid[])
returns table (location_id uuid, features jsonb)
language sql stable security definer
set search_path = ''
as $$
  select l.id, private.customer_features(l.business_id, l.client_id)
  from public.locations l
  where l.id = any (p_locations)
$$;

revoke execute on function
  private.customer_features(uuid, uuid), public.location_features(uuid), public.features_at(uuid[]),
  public.save_client_features(uuid, text, uuid, uuid, jsonb)
from public, anon, authenticated;
grant execute on function public.location_features(uuid) to authenticated, service_role;
grant execute on function public.features_at(uuid[]), public.save_client_features(uuid, text, uuid, uuid, jsonb) to service_role;
