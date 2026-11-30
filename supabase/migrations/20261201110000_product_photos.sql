-- Product photos in two sizes (decided 2026-11-30): a 512 by 512 photo for a large view and a
-- 128 by 128 one for lists, both made in the browser from what the office uploads (or, later,
-- from a generated photo). Lists read the small one, so they load less than before.
--
--   - `photo_path` keeps the large photo (the 160 imported photos are 256 by 256 and stay);
--     `thumb_path` is new, for lists. A list shows the small photo, else the large one.
--   - The files are written by the server, under the business's folder in the private
--     product-photos bucket; this function only records them, for whoever keeps products.
--   - It gives back the paths it replaced, so the server can remove those files.

alter table public.products add column thumb_path text;

-- Sets a product's photo in both sizes, or takes it off when both are null.
create function public.set_product_photo(p_user uuid, p_via text, p_business uuid, p_product uuid, p_photo text, p_thumb text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'products.manage');
  before public.products;
begin
  if (p_photo is null) <> (p_thumb is null) then raise exception 'invalid' using errcode = 'P0001'; end if;
  -- Only files in the business's own folder.
  if p_photo is not null and (split_part(p_photo, '/', 1) <> p_business::text or split_part(p_thumb, '/', 1) <> p_business::text) then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  select * into before from public.products p where p.id = p_product and p.business_id = p_business for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.products p set photo_path = p_photo, thumb_path = p_thumb where p.id = p_product;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, case when p_photo is null then 'remove_product_photo' else 'set_product_photo' end, 'product', p_product,
    jsonb_build_object('photo', p_photo, 'before', before.photo_path));
  return jsonb_build_object('photo', before.photo_path, 'thumb', before.thumb_path);
end;
$$;

revoke execute on function public.set_product_photo(uuid, text, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_product_photo(uuid, text, uuid, uuid, text, text) to service_role;
