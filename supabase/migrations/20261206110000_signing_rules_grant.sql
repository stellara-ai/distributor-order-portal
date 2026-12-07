-- The delivery save and the signing choices save run as the server (service_role) and read
-- these two helpers; 20261206100000 took them from everyone else but never gave them to it,
-- so every signature failed with "permission denied for function signing_rules".
grant execute on function private.signing_rules(uuid), private.signing_valid(jsonb) to service_role;
