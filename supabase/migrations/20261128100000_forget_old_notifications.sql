-- How long notifications are kept, and the nightly cleanup. Each business may set its own periods in
-- `business_settings.notification_options.keep` (days: `readDays`, `unreadDays`, `sentDays`); absent,
-- the app's: read in-app ones 90 days after they were read, unread ones 180 days, and the record of a
-- sent (or failed) email or text 90 days. The order's own history keeps what happened, so nothing of
-- record is lost. An event turned into notifications is kept 90 days, then forgotten too.
create function private.forget_old_notifications()
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  with chosen as (
    select b.id as business_id, s.notification_options -> 'keep' as keep
    from public.businesses b left join public.business_settings s on s.business_id = b.id
  ),
  keep as (
    -- A period the business set, from a week to ten years; otherwise the app's.
    select business_id,
      coalesce(case when keep ->> 'readDays' ~ '^[0-9]{1,4}$' then least(greatest((keep ->> 'readDays')::int, 7), 3650) end, 90) as read_days,
      coalesce(case when keep ->> 'unreadDays' ~ '^[0-9]{1,4}$' then least(greatest((keep ->> 'unreadDays')::int, 7), 3650) end, 180) as unread_days,
      coalesce(case when keep ->> 'sentDays' ~ '^[0-9]{1,4}$' then least(greatest((keep ->> 'sentDays')::int, 7), 3650) end, 90) as sent_days
    from chosen
  )
  delete from public.notifications n
  using keep k
  where n.business_id = k.business_id and (
    (n.channel = 'in_app' and n.read_at is not null and n.read_at < now() - make_interval(days => k.read_days))
    or (n.channel = 'in_app' and n.read_at is null and n.created_at < now() - make_interval(days => k.unread_days))
    or (n.channel <> 'in_app' and n.status in ('sent', 'failed', 'skipped') and n.created_at < now() - make_interval(days => k.sent_days))
  );

  delete from public.notification_events e where e.expanded_at < now() - interval '90 days';
end;
$$;
revoke execute on function private.forget_old_notifications() from public, anon, authenticated;

-- Every night at 3:41 in the morning, Miami time in winter (08:41 UTC).
select cron.schedule('forget-old-notifications', '41 8 * * *', 'select private.forget_old_notifications()');
