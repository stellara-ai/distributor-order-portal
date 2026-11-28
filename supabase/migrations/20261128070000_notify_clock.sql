-- The database's clock wakes the notification sender every minute, as it wakes the invoice worker.
-- Applied only once the `notify` function is deployed, so it never calls an address that is not there.
select cron.schedule('send-notifications', '* * * * *', 'select private.wake_notification_worker()');
