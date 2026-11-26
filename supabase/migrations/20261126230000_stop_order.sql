-- The order the driver chose for a day's stops: dragged into place on the Deliver list, and read
-- by every device and by an AI agent ("put Coral Gables first"). One list per business and day
-- for now; when routes come, one per route. A place not in it (a new order) goes after the rest,
-- by the time asked for.

create table public.stop_orders (
  business_id uuid not null references public.businesses (id) on delete cascade,
  day date not null,
  location_ids uuid[] not null check (cardinality(location_ids) <= 500),
  updated_by uuid not null references public.memberships (id) on delete restrict,
  updated_at timestamptz not null default now(),
  primary key (business_id, day)
);
create index on public.stop_orders (updated_by);

alter table public.stop_orders enable row level security;
grant select on public.stop_orders to authenticated;

-- The office and the drivers read it; clients never do. Written only by `set_stop_order`, below.
create policy "Staff read the stop order" on public.stop_orders for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')));

-- Keeps the order given, each place once, leaving out any place that is not the business's. Saving the same
-- order again changes nothing more.
create function public.set_stop_order(p_user uuid, p_business uuid, p_day date, p_locations uuid[])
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

  insert into public.stop_orders (business_id, day, location_ids, updated_by)
  values (p_business, p_day, kept, who)
  on conflict (business_id, day) do update
    set location_ids = excluded.location_ids, updated_by = excluded.updated_by, updated_at = now()
    where public.stop_orders.location_ids is distinct from excluded.location_ids;
end;
$$;

revoke execute on function public.set_stop_order(uuid, uuid, date, uuid[]) from public, anon, authenticated;
grant execute on function public.set_stop_order(uuid, uuid, date, uuid[]) to service_role;
