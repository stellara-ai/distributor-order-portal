-- The business's office reads its customers' favorites and the days one is set aside (owner, 2026-12-12), as it already
-- reads their scheduled sends: so "view as" a customer shows the customer's Favorites screen. Writing stays with the
-- location's people, through the use cases. Reminders stay personal and are not opened.
drop policy "A location's people read its favorites" on public.favorite_orders;
create policy "A location's people and the business's staff read its favorites" on public.favorite_orders for select to authenticated
  using (
    business_id in (select private.my_businesses('{admin}'))
    or location_id in (select private.my_locations())
  );

drop policy "A location's people read its set-aside favorites" on public.favorite_skips;
create policy "A location's people and the business's staff read its set-aside favorites" on public.favorite_skips for select to authenticated
  using (
    business_id in (select private.my_businesses('{admin}'))
    or location_id in (select private.my_locations())
  );
