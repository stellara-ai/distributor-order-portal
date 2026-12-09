-- How a product is packed, as fields of its own, and what the business says about it (owner,
-- 2026-12-09). The unit stays the one text every screen, order and invoice reads: where a product has
-- a pack, the app writes the unit from it in both languages. A pack read from a catalog's own text is
-- a proposal (pack_confirmed false) until someone sets or checks it; a later import's reading never
-- overwrites a confirmed pack. source_name keeps the name a catalog gave where the pack was taken
-- out of it, for matching the next file.
alter table public.products
  add column sell_unit text check (sell_unit in ('case', 'box', 'flat', 'bag', 'sack', 'tray', 'bunch', 'dozen', 'each', 'gallon', 'pound')),
  add column pack_count integer check (pack_count between 1 and 100000),
  add column pack_size numeric(9, 3) check (pack_size > 0 and pack_size <= 100000),
  add column pack_size_unit text check (pack_size_unit in ('lb', 'oz', 'kg', 'g', 'gal', 'qt', 'l', 'ml', 'ct')),
  add column pack_confirmed boolean not null default false,
  add column source_name text,
  add column description_en text not null default '' check (char_length(description_en) <= 500),
  add column description_es text not null default '' check (char_length(description_es) <= 500);

comment on column public.products.sell_unit is 'What it is sold by: case, box, flat, bag, sack, tray, bunch, dozen, each, gallon, pound.';
comment on column public.products.pack_count is 'How many are inside (the 6 of 6/3 LB).';
comment on column public.products.pack_size is 'The size of each (the 3 of 6/3 LB), in pack_size_unit.';
comment on column public.products.pack_confirmed is 'Set or checked by a person; a later import''s reading leaves the pack as it is.';
comment on column public.products.source_name is 'The name a catalog gave, where the pack was taken out of it.';

-- From the live definition, with the pack, the description and the catalog's name. A key left out
-- keeps what the product has.
create or replace function private.put_product(p_business uuid, p_product jsonb)
 returns uuid
 language plpgsql
 set search_path to ''
as $function$
declare
  product uuid := nullif(p_product ->> 'id', '')::uuid;
  code text := btrim(p_product ->> 'item_code');
  v_name_en text := btrim(p_product ->> 'name_en');
  v_name_es text := coalesce(nullif(btrim(p_product ->> 'name_es'), ''), btrim(p_product ->> 'name_en'));
  v_unit_en text := coalesce(btrim(p_product ->> 'unit_en'), '');
  v_unit_es text := coalesce(nullif(btrim(p_product ->> 'unit_es'), ''), btrim(p_product ->> 'unit_en'), '');
  category uuid := nullif(p_product ->> 'category_id', '')::uuid;
  has_pack boolean := p_product ? 'pack_confirmed';
  confirmed boolean := coalesce((p_product ->> 'pack_confirmed')::boolean, false);
  has_description boolean := p_product ? 'description_en';
  saved uuid;
begin
  if code is null or code = '' or v_name_en is null or v_name_en = '' then raise exception 'invalid' using errcode = 'P0001'; end if;
  if category is null then
    category := private.category_named(p_business, p_product ->> 'category_name');
  elsif not exists (select 1 from public.categories c where c.id = category and c.business_id = p_business) then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if product is null then
    insert into public.products (business_id, category_id, item_code, name_en, name_es, unit_en, unit_es, traceability_list, active,
      sell_unit, pack_count, pack_size, pack_size_unit, pack_confirmed, source_name, description_en, description_es)
    values (p_business, category, code, v_name_en, v_name_es, v_unit_en, v_unit_es,
      coalesce((p_product ->> 'traceability_list')::boolean, false), coalesce((p_product ->> 'active')::boolean, true),
      p_product ->> 'sell_unit', (p_product ->> 'pack_count')::integer, (p_product ->> 'pack_size')::numeric, p_product ->> 'pack_size_unit',
      has_pack and confirmed, nullif(btrim(p_product ->> 'source_name'), ''),
      coalesce(btrim(p_product ->> 'description_en'), ''), coalesce(btrim(p_product ->> 'description_es'), ''))
    returning id into saved;
  else
    update public.products p set category_id = category, item_code = code, name_en = v_name_en, name_es = v_name_es,
      -- A proposal read from a catalog leaves a confirmed pack, and the unit written from it, as they are.
      unit_en = case when p.pack_confirmed and has_pack and not confirmed then p.unit_en else v_unit_en end,
      unit_es = case when p.pack_confirmed and has_pack and not confirmed then p.unit_es else v_unit_es end,
      sell_unit = case when has_pack and (confirmed or not p.pack_confirmed) then p_product ->> 'sell_unit' else p.sell_unit end,
      pack_count = case when has_pack and (confirmed or not p.pack_confirmed) then (p_product ->> 'pack_count')::integer else p.pack_count end,
      pack_size = case when has_pack and (confirmed or not p.pack_confirmed) then (p_product ->> 'pack_size')::numeric else p.pack_size end,
      pack_size_unit = case when has_pack and (confirmed or not p.pack_confirmed) then p_product ->> 'pack_size_unit' else p.pack_size_unit end,
      pack_confirmed = p.pack_confirmed or (has_pack and confirmed),
      source_name = case when p_product ? 'source_name' then nullif(btrim(p_product ->> 'source_name'), '') else p.source_name end,
      description_en = case when has_description then coalesce(btrim(p_product ->> 'description_en'), '') else p.description_en end,
      description_es = case when has_description then coalesce(btrim(p_product ->> 'description_es'), '') else p.description_es end,
      traceability_list = coalesce((p_product ->> 'traceability_list')::boolean, p.traceability_list),
      active = coalesce((p_product ->> 'active')::boolean, p.active)
    where p.id = product and p.business_id = p_business
    returning p.id into saved;
    if saved is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  return saved;
end;
$function$;
