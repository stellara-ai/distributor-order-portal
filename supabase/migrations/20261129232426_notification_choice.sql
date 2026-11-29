-- A person's own notification choices (docs/notifications-plan.md, step 2): which events reach
-- them on which channel. Chosen in Preferences, or by an AI agent ("stop emailing me about new
-- orders"). The server checks which events and channels the person may choose (core/notifications.ts);
-- this function checks again that the choice is the person's own, and keeps it.

-- Keeps one choice for the person's own membership in the business. Saying it again changes nothing.
create function public.set_notification_choice(p_user uuid, p_business uuid, p_event text, p_channel text, p_enabled boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  mine uuid;
begin
  if not private.notification_event_ok(p_event) or not private.notification_channel_ok(p_channel) then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  select m.id into mine from public.memberships m
  where m.user_id = p_user and m.business_id = p_business and m.removed_at is null;
  if mine is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.notification_preferences (business_id, membership_id, event, channel, enabled)
  values (p_business, mine, p_event, p_channel, p_enabled)
  on conflict (membership_id, event, channel) do update set enabled = excluded.enabled;
end;
$$;

revoke execute on function public.set_notification_choice(uuid, uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.set_notification_choice(uuid, uuid, text, text, boolean) to service_role;
