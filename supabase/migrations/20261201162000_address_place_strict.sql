-- A checked address missing one of its fields is refused: a missing field compared to 'string' is
-- unknown, and a check lets unknown through, so each comparison now counts unknown as false.
create or replace function private.address_place_ok(p_place jsonb)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_place is null or coalesce(
    jsonb_typeof(p_place) = 'object'
    and jsonb_typeof(p_place -> 'placeId') = 'string'
    and jsonb_typeof(p_place -> 'street') = 'string'
    and jsonb_typeof(p_place -> 'city') = 'string'
    and not (p_place ? 'lat' or p_place ? 'lng')
    and pg_column_size(p_place) < 4000,
    false
  )
$$;
