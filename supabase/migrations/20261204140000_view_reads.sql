-- The office reads its saved views and its own bar through row-level security, which needs the
-- table grant as well: the foundation takes every right away from new tables by default, and the
-- two migrations that made these tables (20261204120000, 20261204130000) did not give it back.
grant select on public.saved_views to authenticated;
grant select on public.view_bars to authenticated;
