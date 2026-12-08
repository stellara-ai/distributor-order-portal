-- The events' saves (save_event_settings, save_tell_everyone, set_event_choice) run as the server
-- and check each event and setting with these two helpers, as do the check constraints on
-- event_settings and event_choices. The server could not run them, so every save was refused
-- (42501). They only compare a word with a fixed list.
grant execute on function private.order_event_ok(text) to service_role;
grant execute on function private.event_setting_ok(text) to service_role;
