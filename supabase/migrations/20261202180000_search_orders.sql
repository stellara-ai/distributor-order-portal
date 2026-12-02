-- Finding orders (owner, 2026-12-02, needed before go-live): the office's and the customer's order
-- lists filter, sort and page on the server instead of loading every order the business ever had.
-- One search with the reader's own rights (row-level security decides what they may see): the
-- office searches its business, a customer the locations their membership lists. It gives the
-- page's order references in order and how many match in all; the screens then read those orders
-- as they read any. The invoice export uses the same search.
--
-- Statuses as the screens say them: sent (to invoice), confirmed (invoiced), delivered, canceled.
-- The words searched (order number, invoice number, client or location name) arrive with the
-- wildcards % and _ already escaped by the app.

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
  p_offset integer default 0
)
returns table (reference text, matches bigint)
language sql stable security invoker
set search_path = ''
as $$
  with found as (
    select o.id, o.reference, o.delivery_date, o.sent_at, c.name as client_name
    from public.orders o
    join public.locations l on l.id = o.location_id
    join public.clients c on c.id = l.client_id
    where o.business_id = p_business
      and (p_from is null or o.delivery_date >= p_from)
      and (p_to is null or o.delivery_date <= p_to)
      and (p_statuses is null or cardinality(p_statuses) = 0 or o.status = any (p_statuses))
      and (p_client is null or l.client_id = p_client)
      and (p_location is null or o.location_id = p_location)
      and (p_route is null or exists (select 1 from public.route_stops s where s.location_id = o.location_id and s.route_id = p_route))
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
revoke execute on function public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer) from public, anon;
grant execute on function public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer) to authenticated;

-- The office's lists by delivery day, newest first.
create index if not exists orders_business_delivery on public.orders (business_id, delivery_date desc);
