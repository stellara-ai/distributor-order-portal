-- Reading notifications. This project takes every right away by default and grants each table on
-- its own (foundation); the notifications tables were never granted, so a signed-in person could
-- not read even their own (the bell stayed empty), and the read rules' own helper could not run.
-- Row-level security still decides which rows: a person their own notifications, choices and
-- devices; the office its business's defaults, wording, addresses and allowances; a chef what their
-- locations allow. `notification_events` stays the server's only.
grant select on
  public.notifications, public.notification_preferences, public.notification_defaults, public.notification_templates,
  public.location_notification_addresses, public.notification_allowances, public.push_subscriptions
to authenticated;
grant execute on function private.my_memberships() to authenticated;
