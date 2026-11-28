-- The notifications tables check their event and channel with two small functions. A check runs with
-- the rights of whoever writes the row, and the server's role could not run them, so the sender was
-- refused (42501) on every notification it kept, and marking read and recording a send would be too.
-- The functions only answer whether a word is on a fixed list; nothing else may call them.
grant execute on function private.notification_event_ok(text), private.notification_channel_ok(text) to service_role;
