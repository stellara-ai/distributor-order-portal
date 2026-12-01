-- The check on a checked address runs as whoever saves the row; the server's role must be allowed
-- to run it (missed in 20261201160000_addresses, which made every client, location and business
-- save fail on staging until this).
grant execute on function private.address_place_ok(jsonb) to service_role;
