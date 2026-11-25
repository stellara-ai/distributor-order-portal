-- What bringing in a business's own records needs.

-- What the office should check about a product: a missing unit, an unclear code. Null once it has.
-- Only the office reads it, so it sits apart from what chefs read.
create table public.product_reviews (
  product_id uuid primary key,
  business_id uuid not null,
  note text not null check (char_length(note) between 1 and 1000),
  foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade
);
create index on public.product_reviews (business_id);
grant select on public.product_reviews to authenticated;
create policy "The office reads what to review" on public.product_reviews for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

-- A location billed under its own name. Null bills the client.
alter table public.locations add column bill_to text[] check (cardinality(bill_to) between 1 and 4);
