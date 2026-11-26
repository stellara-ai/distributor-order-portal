-- What the driver has put on the truck, line by line: the pick list's ticks. One row per order
-- line loaded, with the quantity it had then, so a line the office changes afterwards shows as
-- not loaded again. Ticking a product in the pick list ticks every line of it for that day.
-- A lot code for traceability will attach here later, to the line that goes to each customer.

create table public.order_item_loads (
  order_item_id uuid primary key references public.order_items (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  quantity integer not null check (quantity >= 0),
  loaded_by uuid not null references public.memberships (id) on delete restrict,
  loaded_at timestamptz not null default now()
);
create index on public.order_item_loads (business_id, loaded_at);
create index on public.order_item_loads (location_id);
create index on public.order_item_loads (loaded_by);

alter table public.order_item_loads enable row level security;
grant select on public.order_item_loads to authenticated;

-- The office and the drivers read it; clients never do. Written only by `set_loaded`, below.
create policy "Staff read what is loaded" on public.order_item_loads for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')));

-- ---------------------------------------------------------------------------
-- The business's own people: the office or a driver
-- ---------------------------------------------------------------------------

create function private.staff_member(p_user uuid, p_business uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  found_id uuid;
begin
  select m.id into found_id from public.memberships m
  where m.user_id = p_user and m.business_id = p_business and m.role in ('admin', 'driver') and m.removed_at is null
  for share;
  if found_id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  return found_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Ticking and unticking
-- ---------------------------------------------------------------------------

-- Marks the given lines loaded, with their quantity now, or takes the mark off. Only lines of
-- the business's orders still to be delivered count; any other is left alone. Doing it again
-- changes nothing more. Gives how many lines it marked or unmarked.
create function public.set_loaded(p_user uuid, p_business uuid, p_items uuid[], p_loaded boolean)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.staff_member(p_user, p_business);
  touched integer;
begin
  if p_loaded then
    insert into public.order_item_loads (order_item_id, business_id, location_id, quantity, loaded_by)
    select i.id, i.business_id, i.location_id, i.quantity, who
    from public.order_items i
    join public.orders o on o.id = i.order_id
    where i.id = any (p_items) and i.business_id = p_business and o.status in ('sent', 'confirmed') and i.quantity > 0
    on conflict (order_item_id) do update
      set quantity = excluded.quantity, loaded_by = excluded.loaded_by, loaded_at = now()
      where public.order_item_loads.quantity is distinct from excluded.quantity;
  else
    delete from public.order_item_loads l
    using public.order_items i, public.orders o
    where l.order_item_id = i.id and o.id = i.order_id
      and l.order_item_id = any (p_items) and l.business_id = p_business and o.status in ('sent', 'confirmed');
  end if;
  get diagnostics touched = row_count;
  return touched;
end;
$$;

revoke execute on function private.staff_member(uuid, uuid), public.set_loaded(uuid, uuid, uuid[], boolean) from public, anon, authenticated;
grant execute on function private.staff_member(uuid, uuid), public.set_loaded(uuid, uuid, uuid[], boolean) to service_role;
