-- The server calls the staff check inside set_business_messaging (which runs as the server, not as
-- its owner), so the server needs the right to run it, as for the other private checks.
grant execute on function private.platform_owner(uuid) to service_role;
