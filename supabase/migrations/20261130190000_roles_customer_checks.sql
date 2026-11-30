-- Roles and permissions, step A2b: the customers' own actions ask the one check, at the location.
-- Sending an order needs `orders.place`; changing it, asking to cancel or taking that back needs
-- `orders.change`; signing on their own device needs `deliveries.sign`; recording a delivery for the
-- business needs `deliveries.record`. Each is asked with `private.can_at`, so a role held at one
-- location (A1) counts there. What each person may do does not change: their roles hold what they did.
--
-- As in A2, each function keeps its body; only the lines named here change, rewritten from the
-- function as it is in the database, and the migration stops if any is not where expected.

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

-- Sending, changing and cancelling, at the order's location.
select private.rewrite_function(
  'save_chef_order',
  $old$  for share of m;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
$old$,
  $new$  for share of m;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- The one check, at this location: sending needs orders.place; changing or cancelling, orders.change.
  if not private.can_at(p_user, place.business_id, place.id, case when p_action = 'submit_order' then 'orders.place' else 'orders.change' end) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
$new$
);

-- Recording a delivery: the business's people who record deliveries; a customer of this location who
-- signs on their own device, where the client signs.
select private.rewrite_function(
  'record_delivery',
  $old$      m.role in ('admin', 'driver')
      or (m.role = 'client' and may and m.client_id = place.client_id and (m.all_locations or exists (
        select 1 from public.membership_locations ml where ml.membership_id = m.id and ml.location_id = place.id
      )))$old$,
  $new$      (m.client_id is null and private.can(p_user, place.business_id, 'deliveries.record'))
      or (m.client_id = place.client_id and may and private.can_at(p_user, place.business_id, place.id, 'deliveries.sign'))$new$
);

drop function private.rewrite_function(text, text, text);
