-- The office's order list hears new and changed orders live (Supabase Realtime), so a chef's order
-- shows in about a second instead of on the next check; the list's own check slows to every five
-- minutes, as a safety net. Each person still receives only the orders their read rules show them.
alter publication supabase_realtime add table public.orders;
