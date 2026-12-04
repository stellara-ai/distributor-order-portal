-- The read policies on saved views and the views bar asked private.can, which signed-in people may
-- not call, so every read was refused. They now ask private.businesses_where, as the other tables'
-- policies do: the businesses where the person's role opens the office.
drop policy "The office reads its own views and the shared ones" on public.saved_views;
create policy "The office reads its own views and the shared ones" on public.saved_views for select to authenticated
  using (
    (user_id = (select auth.uid()) or shared)
    and business_id in (select private.businesses_where('office.open'))
  );

drop policy "The office reads its own bar" on public.view_bars;
create policy "The office reads its own bar" on public.view_bars for select to authenticated
  using (user_id = (select auth.uid()) and business_id in (select private.businesses_where('office.open')));
