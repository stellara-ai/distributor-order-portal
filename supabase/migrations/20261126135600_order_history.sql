-- An order's history, step by step: every audit record of an order keeps the order as that step left it,
-- and the history is read through one function that decides who sees what.

-- ---------------------------------------------------------------------------
-- Whether a location's own people see what each change did (shown unless the office turns it off)
-- ---------------------------------------------------------------------------

alter table public.businesses add column client_sees_changes boolean not null default true;
-- Null takes the business's.
alter table public.locations add column client_sees_changes boolean;

-- ---------------------------------------------------------------------------
-- The order as each step left it
-- ---------------------------------------------------------------------------

-- Every save writes its audit record after it has changed the order, so the order read here is the one that
-- step made: its day, time, note, status and every line. Older records have none, and say less.
create function private.keep_order_after()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.entity = 'order' and new.entity_id is not null then
    new.details := new.details || jsonb_build_object('after', (
      select jsonb_build_object(
        'status', o.status,
        'delivery_date', o.delivery_date,
        'delivery_time', o.delivery_time,
        'note', o.note,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', i.id, 'product_id', i.product_id, 'name_en', i.name_en, 'name_es', i.name_es,
            'quantity', i.quantity, 'unit_price_cents', i.unit_price_cents, 'removal_reason', i.removal_reason, 'substitutes', i.substitutes
          ) order by i.position)
          from public.order_items i where i.order_id = o.id
        ), '[]'::jsonb)
      )
      from public.orders o where o.id = new.entity_id
    ));
  end if;
  return new;
end;
$$;
revoke execute on function private.keep_order_after() from public, anon, authenticated;

create trigger audit_keeps_the_order before insert on public.audit_log
for each row execute function private.keep_order_after();

-- ---------------------------------------------------------------------------
-- Reading it
-- ---------------------------------------------------------------------------

-- The office and drivers of the business read every step with every name. A client user of the location
-- reads it where the location shows changes, with the office's people as the office: no name.
create function public.order_history(p_location uuid, p_reference text)
returns table (at timestamptz, action text, by_name text, by_office boolean, after jsonb)
language sql stable security definer
set search_path = ''
as $$
  with place as (
    select l.id, l.business_id, coalesce(l.client_sees_changes, b.client_sees_changes) as open
    from public.locations l join public.businesses b on b.id = l.business_id
    where l.id = p_location
  ), allowed as (
    select
      exists (select 1 from place p where p.business_id in (select private.my_businesses('{admin,driver}'))) as staff,
      exists (select 1 from place p where p.open and p.id in (select private.my_locations())) as client
  )
  select a.at, a.action,
    case when m.role = 'client' or (select staff from allowed) then m.name end,
    coalesce(m.role <> 'client', true),
    a.details -> 'after'
  from public.audit_log a
  join public.orders o on o.id = a.entity_id
  join place p on p.id = o.location_id and p.business_id = a.business_id
  left join public.memberships m on m.id = a.membership_id
  where a.entity = 'order' and o.reference = p_reference
    and ((select staff from allowed) or (select client from allowed))
  order by a.at, a.id
$$;
revoke execute on function public.order_history(uuid, text) from public, anon;
grant execute on function public.order_history(uuid, text) to authenticated;
