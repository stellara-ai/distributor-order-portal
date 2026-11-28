-- The notification sender: a message it took is held for ten minutes. If the sender stopped before it
-- recorded the result (a crash, a timeout), the message is taken again once the hold has passed, so
-- nothing waits in "sending" for ever. Should the email have gone out before the stop, it goes once
-- more: better twice than never. After the last try it is marked failed, with the reason.
create or replace function public.claim_notifications(p_limit integer default 50)
returns setof public.notifications
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.notifications n set status = 'failed', error = 'Stopped while sending, after the last try'
  where n.status = 'sending' and n.next_try_at <= now() and n.attempts >= 6;

  return query
  update public.notifications n set status = 'sending', attempts = n.attempts + 1, next_try_at = now() + interval '10 minutes'
  where n.id in (
    select id from public.notifications
    where status in ('waiting', 'failed', 'sending') and next_try_at <= now() and channel <> 'in_app' and attempts < 6
    order by next_try_at
    limit greatest(1, least(p_limit, 200))
    for update skip locked
  )
  returning n.*;
end;
$$;
revoke execute on function public.claim_notifications(integer) from public, anon, authenticated;

-- The database's clock wakes the sender every minute, as it wakes the invoice worker. Applied only
-- once the `notify` function is deployed, so it never calls an address that is not there.
select cron.schedule('send-notifications', '* * * * *', 'select private.wake_notification_worker()');
