-- Price lists, task 1.15 second part (decided 2026-11-30): the office keeps the business's price
-- lists in Negocio, Precios (whoever's role sets prices), and gives each client its list and a
-- location its own when it differs (whoever keeps clients). One list is the business's default:
-- a new client starts with it, so no client is ever without prices. A price change reaches new
-- orders only, since each order line keeps its own price.
--
-- Also fixed: saving a price for the client while pricing an order line failed the whole save
-- when neither the location nor its client had a list; now the price is just not kept.

alter table public.businesses add column default_price_list_id uuid;
alter table public.businesses add foreign key (default_price_list_id, id) references public.price_lists (id, business_id) on delete restrict;

-- A business with one list starts with it as the default (LAMO's "Hospitales").
update public.businesses b set default_price_list_id = sole.id
from (select business_id, min(id::text)::uuid as id from public.price_lists group by business_id having count(*) = 1) as sole
where sole.business_id = b.id and b.default_price_list_id is null;

-- A client made without a list starts with the business's default.
create function private.client_default_price_list()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.price_list_id is null then
    select b.default_price_list_id into new.price_list_id from public.businesses b where b.id = new.business_id;
  end if;
  return new;
end;
$$;
revoke execute on function private.client_default_price_list() from public, anon, authenticated;
create trigger clients_default_price_list before insert on public.clients
for each row execute function private.client_default_price_list();

-- A new list (copying another's prices), or one renamed; and, when asked, the default.
create function public.save_price_list(p_user uuid, p_via text, p_business uuid, p_list uuid, p_name text, p_copy_from uuid, p_default boolean)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'prices.set');
  saved uuid;
begin
  if p_list is null then
    insert into public.price_lists (business_id, name) values (p_business, btrim(p_name)) returning id into saved;
    if p_copy_from is not null then
      if not exists (select 1 from public.price_lists l where l.id = p_copy_from and l.business_id = p_business) then
        raise exception 'not_allowed' using errcode = 'P0001';
      end if;
      insert into public.price_list_items (price_list_id, product_id, business_id, price_cents)
      select saved, i.product_id, p_business, i.price_cents from public.price_list_items i where i.price_list_id = p_copy_from;
    end if;
  else
    update public.price_lists l set name = btrim(p_name) where l.id = p_list and l.business_id = p_business returning l.id into saved;
    if saved is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  if p_default then
    update public.businesses b set default_price_list_id = saved where b.id = p_business;
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_price_list', 'price_list', saved, jsonb_build_object('name', btrim(p_name), 'copy_from', p_copy_from, 'default', p_default));
  return saved;
end;
$$;

-- Takes a list away; refused while a client, a location or the default uses it.
create function public.remove_price_list(p_user uuid, p_via text, p_business uuid, p_list uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'prices.set');
begin
  if exists (select 1 from public.clients c where c.price_list_id = p_list)
    or exists (select 1 from public.locations l where l.price_list_id = p_list)
    or exists (select 1 from public.businesses b where b.default_price_list_id = p_list) then
    raise exception 'in_use' using errcode = 'P0001';
  end if;
  delete from public.price_lists l where l.id = p_list and l.business_id = p_business;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'remove_price_list', 'price_list', p_list, '{}'::jsonb);
end;
$$;

-- Sets prices on a list, or takes products off it with a null price, all together.
create function public.set_prices(p_user uuid, p_via text, p_business uuid, p_list uuid, p_changes jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'prices.set');
  change jsonb;
  done integer := 0;
begin
  if not exists (select 1 from public.price_lists l where l.id = p_list and l.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) > 5000 then raise exception 'invalid' using errcode = 'P0001'; end if;
  for change in select value from jsonb_array_elements(p_changes) loop
    if not exists (select 1 from public.products p where p.id = (change ->> 'product_id')::uuid and p.business_id = p_business) then
      raise exception 'invalid' using errcode = 'P0001';
    end if;
    if change -> 'price_cents' is null or jsonb_typeof(change -> 'price_cents') = 'null' then
      delete from public.price_list_items i where i.price_list_id = p_list and i.product_id = (change ->> 'product_id')::uuid;
    else
      insert into public.price_list_items (price_list_id, product_id, business_id, price_cents)
      values (p_list, (change ->> 'product_id')::uuid, p_business, (change ->> 'price_cents')::int)
      on conflict (price_list_id, product_id) do update set price_cents = excluded.price_cents, updated_at = now();
    end if;
    done := done + 1;
  end loop;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'set_prices', 'price_list', p_list,
    case when done = 1 then p_changes -> 0 else jsonb_build_object('changed', done) end);
  return done;
end;
$$;

-- Gives a client its list (it always has one), or a location its own (null: its client's).
create function public.assign_price_list(p_user uuid, p_via text, p_business uuid, p_client uuid, p_location uuid, p_list uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
begin
  if (p_client is null) = (p_location is null) or (p_client is not null and p_list is null) then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if p_list is not null and not exists (select 1 from public.price_lists l where l.id = p_list and l.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_client is not null then
    update public.clients c set price_list_id = p_list where c.id = p_client and c.business_id = p_business;
  else
    update public.locations l set price_list_id = p_list where l.id = p_location and l.business_id = p_business;
  end if;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'assign_price_list', case when p_client is not null then 'client' else 'location' end, coalesce(p_client, p_location),
    jsonb_build_object('price_list', p_list));
end;
$$;

-- Saving a price for the client from an order line: only where there is a list to keep it on.
-- The insert becomes an insert of nothing when there is none, and its audit line is then skipped.
do $$
declare
  definition text := pg_get_functiondef('public.save_office_order(uuid, text, text, uuid, text, integer, jsonb, jsonb)'::regprocedure);
  before_text text := $t$values (price_list, (p_price ->> 'product_id')::uuid, p_business, (p_price ->> 'price_cents')::int)$t$;
begin
  if (length(definition) - length(replace(definition, before_text, ''))) / length(before_text) <> 1 then
    raise exception 'save_office_order does not hold the expected text once';
  end if;
  execute replace(definition, before_text, $t$select price_list, (p_price ->> 'product_id')::uuid, p_business, (p_price ->> 'price_cents')::int where price_list is not null$t$);
end;
$$;

revoke execute on function
  public.save_price_list(uuid, text, uuid, uuid, text, uuid, boolean),
  public.remove_price_list(uuid, text, uuid, uuid),
  public.set_prices(uuid, text, uuid, uuid, jsonb),
  public.assign_price_list(uuid, text, uuid, uuid, uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.save_price_list(uuid, text, uuid, uuid, text, uuid, boolean),
  public.remove_price_list(uuid, text, uuid, uuid),
  public.set_prices(uuid, text, uuid, uuid, jsonb),
  public.assign_price_list(uuid, text, uuid, uuid, uuid, uuid)
to service_role;
