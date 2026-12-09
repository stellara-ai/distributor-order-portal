-- The server saves roles and changes someone's role as service_role. Each of these runs on that
-- path (the check that a role is of one kind, the check that someone's role fits them, the check
-- that every route keeps someone who may drive it), so service_role may run them, as it may
-- private.keeps_a_manager. Without it every role save and change of role was refused (42501).
grant execute on function
  private.keeps_route_drivers(uuid),
  private.role_whole(text[]),
  private.ordering_permissions(),
  private.role_fits(text[], boolean)
to service_role;
