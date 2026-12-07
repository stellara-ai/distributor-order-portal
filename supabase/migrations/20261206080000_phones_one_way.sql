-- Phones kept one way (owner, 2026-12-06): +1 and ten digits, as the app now saves them; screens show
-- (305) 469-1560. Each saved phone that reads as a US number is rewritten so; any other is left as it
-- was. Orders keep the phone they were sent with: what was recorded is not changed.

create function pg_temp.us_phone(typed text) returns text
language sql immutable
as $$
  select '+1' || m[1]
  from (select regexp_match(regexp_replace(typed, '[\s().-]', '', 'g'), '^(?:\+?1)?([2-9]\d{2}[2-9]\d{6})$') as m) as found
  where m is not null
$$;

update public.memberships set phone = pg_temp.us_phone(phone)
where pg_temp.us_phone(phone) is not null and phone <> pg_temp.us_phone(phone);

update public.location_contacts set phone = pg_temp.us_phone(phone)
where pg_temp.us_phone(phone) is not null and phone <> pg_temp.us_phone(phone);

update public.businesses set phone = pg_temp.us_phone(phone)
where pg_temp.us_phone(phone) is not null and phone <> pg_temp.us_phone(phone);
