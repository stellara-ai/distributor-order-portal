-- Notices go out at once (owner, 2026-12-09: orders, deliveries and codes are time-sensitive).
-- Every notice starts as a row in notification_events, so after any statement that records one,
-- the database wakes the notify worker. pg_net sends the wake-up only once the transaction commits,
-- so the worker always finds the event. The once-a-minute timer stays: it retries failed sends,
-- sends the changes held for a sitting (five minutes, as one notice) and runs the clock.
-- Runs that overlap are safe: claim_notifications skips what another run holds, every notice has
-- its own dedupe key, and a favorite's order has one submit key a day.

create function private.wake_notify_on_events()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform private.wake_notification_worker();
  return null;
end;
$$;

revoke execute on function private.wake_notify_on_events() from public, anon, authenticated;

create trigger notify_at_once
after insert on public.notification_events
for each statement
execute function private.wake_notify_on_events();
