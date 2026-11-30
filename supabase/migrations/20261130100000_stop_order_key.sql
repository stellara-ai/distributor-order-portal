-- The order of stops is each person's own for the day (routes, 2026-11-30), keyed by the person and
-- the day alone. Keyed also by the business, the table read as a link between people and businesses,
-- so asking for a person's businesses became ambiguous to the API (300) and sign-in could not list
-- them. A person belongs to one business, so nothing else changes.

alter table public.stop_orders drop constraint stop_orders_pkey;
alter table public.stop_orders add primary key (membership_id, day);

create or replace function public.set_stop_order(p_user uuid, p_business uuid, p_day date, p_locations uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.staff_member(p_user, p_business);
  kept uuid[];
begin
  select coalesce(array_agg(first.id order by first.position), '{}') into kept
  from (
    select wanted.id, min(wanted.position) as position
    from unnest(p_locations) with ordinality as wanted (id, position)
    where exists (select 1 from public.locations l where l.id = wanted.id and l.business_id = p_business)
    group by wanted.id
  ) as first;

  insert into public.stop_orders (business_id, day, membership_id, location_ids, updated_by)
  values (p_business, p_day, who, kept, who)
  on conflict (membership_id, day) do update
    set location_ids = excluded.location_ids, updated_by = excluded.updated_by, updated_at = now()
    where public.stop_orders.location_ids is distinct from excluded.location_ids;
end;
$$;

revoke execute on function public.set_stop_order(uuid, uuid, date, uuid[]) from public, anon, authenticated;
grant execute on function public.set_stop_order(uuid, uuid, date, uuid[]) to service_role;

-- The API reads the new shape at once.
notify pgrst, 'reload schema';
