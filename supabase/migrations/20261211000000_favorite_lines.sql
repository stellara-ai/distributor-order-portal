-- A favorite's products, replaced whole from the review (owner, 2026-12-11): "Update favorite" keeps
-- the order in hand as the favorite it came from. Whoever may order at its location may; the use case
-- setFavoriteLines leaves out products no longer listed. Its name, days and sending stay as they are.

create function public.set_favorite_lines(p_user uuid, p_id uuid, p_lines jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_location uuid;
begin
  select location_id into v_location from public.favorite_orders where id = p_id;
  if v_location is null then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  perform private.ordering_business(p_user, v_location);
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  update public.favorite_orders set lines = p_lines, updated_at = now() where id = p_id;
end;
$$;

revoke execute on function public.set_favorite_lines(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.set_favorite_lines(uuid, uuid, jsonb) to service_role;
