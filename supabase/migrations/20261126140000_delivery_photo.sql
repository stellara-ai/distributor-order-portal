-- A photo of the signed paper, forgotten when the delivery was marked: added once, by the office
-- or a driver, never replaced. Everything else of the record stays as it was saved.
alter table public.deliveries add column photo_added_by uuid;
alter table public.deliveries add column photo_added_at timestamptz;
alter table public.deliveries add foreign key (photo_added_by, business_id) references public.memberships (id, business_id) on delete restrict;
alter table public.deliveries add check ((photo_added_by is null) = (photo_added_at is null));

create function public.add_delivery_photo(p_user uuid, p_via text, p_reference text, p_location uuid, p_photo_path text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  place public.locations;
  who uuid;
  o public.orders;
  d public.deliveries;
  folder text;
begin
  select * into place from public.locations l where l.id = p_location;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select m.id into who from public.memberships m
  where m.user_id = p_user and m.business_id = place.business_id and m.role in ('admin', 'driver') and m.removed_at is null
  for share;
  if who is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into o from public.orders x where x.business_id = place.business_id and x.location_id = place.id and x.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into d from public.deliveries x where x.order_id = o.id and x.outcome = 'signed_on_paper' for update;
  if not found then raise exception 'closed' using errcode = 'P0001'; end if;
  -- The same photo again is the same save.
  if d.photo_path = p_photo_path then return d.id; end if;
  if d.photo_path is not null then raise exception 'closed' using errcode = 'P0001'; end if;
  -- Only a file the server put in this order's own folder.
  folder := place.business_id || '/' || place.id || '/' || o.id || '/';
  if p_photo_path is null or left(p_photo_path, length(folder)) <> folder then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  update public.deliveries x set photo_path = p_photo_path, photo_added_by = who, photo_added_at = now() where x.id = d.id;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (place.business_id, who, p_via, 'add_delivery_photo', 'order', o.id, jsonb_build_object('reference', o.reference, 'delivery', d.id));
  return d.id;
end;
$$;
revoke execute on function public.add_delivery_photo(uuid, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.add_delivery_photo(uuid, text, text, uuid, text) to service_role;
