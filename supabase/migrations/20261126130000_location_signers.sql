-- The people allowed to sign at a location, by name only, for whoever may read that location.
-- The contacts themselves, with their phones and emails, stay the office's and the drivers'.
create function public.location_signers(p_location uuid)
returns table (id uuid, name text)
language sql stable security definer
set search_path = ''
as $$
  select c.id, c.name
  from public.location_contacts c
  where c.location_id = p_location and c.active and c.approved_signer
    and (
      c.business_id in (select private.my_businesses('{admin,driver}'))
      or c.location_id in (select private.my_locations())
    )
  order by c.name
$$;
revoke execute on function public.location_signers(uuid) from public, anon;
grant execute on function public.location_signers(uuid) to authenticated;
