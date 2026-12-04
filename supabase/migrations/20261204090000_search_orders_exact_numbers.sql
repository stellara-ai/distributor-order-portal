-- Explicit search (owner, 2026-12-03): the search box suggests "Order 1070" and "Invoice 1070"
-- apart, and the one picked finds that exact number, instead of every order or invoice starting
-- with the digits typed. Two optional arguments; everything else is unchanged, and the old
-- function, without them, goes.

drop function public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer, text);

create function public.search_orders(
  p_business uuid,
  p_words text default null,
  p_from date default null,
  p_to date default null,
  p_statuses text[] default null,
  p_client uuid default null,
  p_location uuid default null,
  p_route uuid default null,
  p_sort text default 'delivery',
  p_descending boolean default true,
  p_limit integer default 50,
  p_offset integer default 0,
  p_date_of text default 'delivery',
  p_order text default null,
  p_invoice text default null
)
returns table (reference text, matches bigint)
language sql stable security invoker
set search_path = ''
as $$
  with found as (
    select o.id, o.reference, o.delivery_date, o.sent_at, c.name as client_name,
      case p_date_of
        when 'ordered' then (o.sent_at at time zone b.time_zone)::date
        when 'invoiced' then (select min(i.date) from public.invoices i where i.order_id = o.id and i.status = 'issued')
        else o.delivery_date
      end as day
    from public.orders o
    join public.businesses b on b.id = o.business_id
    join public.locations l on l.id = o.location_id
    join public.clients c on c.id = l.client_id
    where o.business_id = p_business
      and (p_statuses is null or cardinality(p_statuses) = 0 or o.status = any (p_statuses))
      and (p_client is null or l.client_id = p_client)
      and (p_location is null or o.location_id = p_location)
      and (p_route is null or exists (select 1 from public.route_stops s where s.location_id = o.location_id and s.route_id = p_route))
      -- An order or invoice number picked from the suggestions is that one number, not every number starting with it.
      and (p_order is null or o.reference = p_order)
      -- A voided invoice's number still finds its order, so an old paper copy can be traced.
      and (p_invoice is null or exists (select 1 from public.invoices i where i.order_id = o.id and upper(i.number) = upper(p_invoice)))
      and (
        p_words is null or p_words = ''
        or o.reference ilike p_words || '%'
        or c.name ilike '%' || p_words || '%'
        or l.name ilike '%' || p_words || '%'
        or exists (select 1 from public.invoices i where i.order_id = o.id and i.number ilike p_words || '%')
      )
  )
  select f.reference, count(*) over () as matches
  from found f
  -- Days asked of an order not yet invoiced, by its invoice day, leave it out.
  where (p_from is null or f.day >= p_from)
    and (p_to is null or f.day <= p_to)
  order by
    case when p_sort = 'delivery' and not p_descending then f.delivery_date end asc,
    case when p_sort = 'delivery' and p_descending then f.delivery_date end desc,
    case when p_sort = 'sent' and not p_descending then f.sent_at end asc,
    case when p_sort = 'sent' and p_descending then f.sent_at end desc,
    case when p_sort = 'reference' and not p_descending then lpad(f.reference, 12, '0') end asc,
    case when p_sort = 'reference' and p_descending then lpad(f.reference, 12, '0') end desc,
    case when p_sort = 'client' and not p_descending then lower(f.client_name) end asc,
    case when p_sort = 'client' and p_descending then lower(f.client_name) end desc,
    f.sent_at desc,
    f.id
  limit least(greatest(p_limit, 1), 500)
  offset greatest(p_offset, 0)
$$;
revoke execute on function public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer, text, text, text) from public, anon;
grant execute on function public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer, text, text, text) to authenticated;
