-- Products, task 1.15 (decided 2026-11-30): the office keeps the business's products in Negocio,
-- Productos, one at a time or by bringing back a spreadsheet of many. Whoever's role holds
-- "Products" (products.manage) may; the use cases check first and these functions again.
--
--   - Each product may be marked as on the FDA's Food Traceability List (FSMA 204), so its lot
--     codes can be kept later from receiving to the invoice.
--   - An item code is required whenever a product is added or changed; products from before
--     that have none keep none until someone edits them, so the column stays nullable for now.
--   - Two codes are the same whatever their case or spacing ("p agfn" is "P AGFN"): the unique
--     index now says so. No two codes on staging clash that way (checked 2026-11-30).
--   - A category named that the business does not have is made, in both languages, last.

alter table public.products add column traceability_list boolean not null default false;

drop index public.products_business_id_item_code_idx;
create unique index products_business_code_idx on public.products (business_id, upper(regexp_replace(btrim(item_code), '\s+', ' ', 'g')));

-- The business's category by its name in either language, made when it has none by that name.
create function private.category_named(p_business uuid, p_name text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  named text := btrim(p_name);
  found uuid;
begin
  if named is null or named = '' or char_length(named) > 80 then raise exception 'invalid' using errcode = 'P0001'; end if;
  select c.id into found from public.categories c
  where c.business_id = p_business and (lower(c.name_en) = lower(named) or lower(c.name_es) = lower(named))
  order by c.position limit 1;
  if found is null then
    insert into public.categories (business_id, name_en, name_es, position)
    select p_business, named, named, coalesce(max(c.position), 0) + 1 from public.categories c where c.business_id = p_business
    returning id into found;
  end if;
  return found;
end;
$$;

-- Writes one of the business's products from its fields (id, item_code, name_en, name_es,
-- unit_en, unit_es, category_id or category_name, traceability_list, active): a new one without
-- an id, else the one with it. A Spanish name or unit left empty is the English one.
create function private.put_product(p_business uuid, p_product jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  product uuid := nullif(p_product ->> 'id', '')::uuid;
  code text := btrim(p_product ->> 'item_code');
  v_name_en text := btrim(p_product ->> 'name_en');
  v_name_es text := coalesce(nullif(btrim(p_product ->> 'name_es'), ''), btrim(p_product ->> 'name_en'));
  v_unit_en text := coalesce(btrim(p_product ->> 'unit_en'), '');
  v_unit_es text := coalesce(nullif(btrim(p_product ->> 'unit_es'), ''), btrim(p_product ->> 'unit_en'), '');
  category uuid := nullif(p_product ->> 'category_id', '')::uuid;
  saved uuid;
begin
  if code is null or code = '' or v_name_en is null or v_name_en = '' then raise exception 'invalid' using errcode = 'P0001'; end if;
  if category is null then
    category := private.category_named(p_business, p_product ->> 'category_name');
  elsif not exists (select 1 from public.categories c where c.id = category and c.business_id = p_business) then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if product is null then
    insert into public.products (business_id, category_id, item_code, name_en, name_es, unit_en, unit_es, traceability_list, active)
    values (p_business, category, code, v_name_en, v_name_es, v_unit_en, v_unit_es,
      coalesce((p_product ->> 'traceability_list')::boolean, false), coalesce((p_product ->> 'active')::boolean, true))
    returning id into saved;
  else
    update public.products p set category_id = category, item_code = code, name_en = v_name_en, name_es = v_name_es,
      unit_en = v_unit_en, unit_es = v_unit_es,
      traceability_list = coalesce((p_product ->> 'traceability_list')::boolean, p.traceability_list),
      active = coalesce((p_product ->> 'active')::boolean, p.active)
    where p.id = product and p.business_id = p_business
    returning p.id into saved;
    if saved is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  return saved;
end;
$$;

-- Adds or changes one product.
create function public.save_product(p_user uuid, p_via text, p_business uuid, p_product jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'products.manage');
  saved uuid;
begin
  saved := private.put_product(p_business, p_product);
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_product', 'product', saved,
    jsonb_build_object('item_code', btrim(p_product ->> 'item_code'), 'name', btrim(p_product ->> 'name_en'), 'new', p_product ->> 'id' is null));
  return saved;
end;
$$;

-- Adds and changes many products together, all or none: a spreadsheet brought back.
create function public.import_products(p_user uuid, p_via text, p_business uuid, p_products jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'products.manage');
  product jsonb;
  saved integer := 0;
begin
  if jsonb_typeof(p_products) <> 'array' or jsonb_array_length(p_products) > 5000 then raise exception 'invalid' using errcode = 'P0001'; end if;
  for product in select value from jsonb_array_elements(p_products) loop
    perform private.put_product(p_business, product);
    saved := saved + 1;
  end loop;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'import_products', 'product', null,
    jsonb_build_object('saved', saved, 'added', (select count(*) from jsonb_array_elements(p_products) e where e.value ->> 'id' is null)));
  return saved;
end;
$$;

revoke execute on function
  private.category_named(uuid, text),
  private.put_product(uuid, jsonb),
  public.save_product(uuid, text, uuid, jsonb),
  public.import_products(uuid, text, uuid, jsonb)
from public, anon, authenticated;
grant execute on function
  private.category_named(uuid, text),
  private.put_product(uuid, jsonb),
  public.save_product(uuid, text, uuid, jsonb),
  public.import_products(uuid, text, uuid, jsonb)
to service_role;
