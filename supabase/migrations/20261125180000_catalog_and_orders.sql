-- Products, prices, and the orders made from them.
--
-- Money is whole cents and quantities are whole thousandths, as in `_shared/core/money.ts`.
-- Not here until something uses them: aliases, the assistant's messages and runs, and
-- adjustments, which wait for promotions.

-- ---------------------------------------------------------------------------
-- Catalog and prices
-- ---------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  name_en text not null check (char_length(name_en) between 1 and 80),
  name_es text not null check (char_length(name_es) between 1 and 80),
  position int not null default 0,
  unique (id, business_id)
);
create index on public.categories (business_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  category_id uuid not null,
  item_code text check (char_length(item_code) between 1 and 30),
  name_en text not null check (char_length(name_en) between 1 and 120),
  name_es text not null check (char_length(name_es) between 1 and 120),
  unit_en text not null default '' check (char_length(unit_en) <= 60),
  unit_es text not null default '' check (char_length(unit_es) <= 60),
  -- In the private product-photos bucket.
  photo_path text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (category_id, business_id) references public.categories (id, business_id) on delete restrict,
  unique (id, business_id)
);
create unique index on public.products (business_id, item_code);
create index on public.products (category_id);

create table public.price_lists (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (id, business_id)
);
create unique index on public.price_lists (business_id, lower(name));

-- The price now. An order keeps the price it was placed at; earlier prices are in the audit log.
create table public.price_list_items (
  price_list_id uuid not null,
  product_id uuid not null,
  business_id uuid not null,
  price_cents int not null check (price_cents >= 0),
  updated_at timestamptz not null default now(),
  primary key (price_list_id, product_id),
  foreign key (price_list_id, business_id) references public.price_lists (id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade
);
create index on public.price_list_items (product_id);
create index on public.price_list_items (business_id);

-- A client's list, unless the location has its own.
alter table public.clients
  add column price_list_id uuid,
  add foreign key (price_list_id, business_id) references public.price_lists (id, business_id) on delete restrict;
alter table public.locations
  add column price_list_id uuid,
  add foreign key (price_list_id, business_id) references public.price_lists (id, business_id) on delete restrict;
create index on public.clients (price_list_id);
create index on public.locations (price_list_id);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------

alter table public.business_settings add column next_order_number bigint not null default 1001 check (next_order_number > 0);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  client_id uuid not null,
  location_id uuid not null,
  reference text not null check (reference ~ '^[0-9]{1,12}$'),
  status text not null default 'sent' check (status in ('sent', 'confirmed', 'delivered', 'canceled')),
  source text not null default 'tap' check (source in ('tap', 'typed', 'voice', 'office')),
  placed_by uuid not null,
  -- As they were when it was sent, so the order reads the same after the person leaves.
  placed_by_name text not null,
  placed_by_email text not null,
  placed_by_phone text,
  sent_at timestamptz not null default now(),
  delivery_date date not null,
  -- The day the chef asked for, when the office moved it.
  moved_from date,
  moved_at timestamptz,
  -- Checked by `_shared/core/delivery.ts`; null means any time that day.
  delivery_time jsonb,
  note text not null default '' check (char_length(note) <= 2000),
  revision int not null default 1 check (revision > 0),
  -- The last change the client made (when, by whom) and the order as first sent.
  chef_change jsonb,
  -- When and by whom the client asked to cancel, and when the office kept it.
  cancel_request jsonb,
  confirmed_at timestamptz,
  delivered_at timestamptz,
  check ((moved_from is null) = (moved_at is null)),
  check (status <> 'confirmed' or confirmed_at is not null),
  check (status <> 'delivered' or delivered_at is not null),
  foreign key (location_id, client_id, business_id) references public.locations (id, client_id, business_id) on delete restrict,
  foreign key (placed_by, business_id) references public.memberships (id, business_id) on delete restrict,
  unique (business_id, reference),
  unique (id, business_id),
  unique (id, location_id, business_id)
);
create index on public.orders (location_id, sent_at desc);
create index on public.orders (business_id, status, delivery_date);
create index on public.orders (placed_by);

-- A product, or something written in that is not in the catalog, priced for that order only.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  order_id uuid not null,
  location_id uuid not null,
  position int not null check (position >= 0),
  product_id uuid,
  -- As they were when it was ordered.
  name_en text not null check (char_length(name_en) between 1 and 200),
  name_es text not null check (char_length(name_es) between 1 and 200),
  unit_en text not null default '',
  unit_es text not null default '',
  quantity int not null check (quantity >= 0),
  unit_price_cents int check (unit_price_cents >= 0),
  -- What the chef ordered, when the office changed it.
  original_quantity int check (original_quantity >= 0),
  removal_reason text check (removal_reason in ('outOfStock', 'substitution', 'chefAsked', 'other')),
  changed_at timestamptz,
  -- When the office added it, and the line it is sent instead of.
  added_at timestamptz,
  substitutes uuid,
  match_source text not null default 'tap' check (match_source in ('tap', 'alias', 'ai', 'office')),
  check ((original_quantity is null) = (changed_at is null)),
  check (removal_reason is null or quantity = 0),
  check (substitutes is null or added_at is not null),
  foreign key (order_id, location_id, business_id) references public.orders (id, location_id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products (id, business_id) on delete restrict,
  unique (id, order_id),
  foreign key (substitutes, order_id) references public.order_items (id, order_id) deferrable initially deferred
);
create unique index on public.order_items (order_id, product_id) where product_id is not null;
create index on public.order_items (product_id);
create index on public.order_items (location_id);

-- One row for each send the server accepted, so a retry returns the order already made or changed.
create table public.order_submissions (
  submit_key uuid primary key,
  business_id uuid not null,
  order_id uuid not null,
  at timestamptz not null default now(),
  foreign key (order_id, business_id) references public.orders (id, business_id) on delete cascade
);
create index on public.order_submissions (order_id);

-- ---------------------------------------------------------------------------
-- Product photos: private, under the business's id, read by its members
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', false, 1048576, array['image/webp', 'image/jpeg', 'image/png']);

create policy "Members read their business's product photos" on storage.objects for select to authenticated
using (
  bucket_id = 'product-photos'
  and (storage.foldername(name))[1] in (select id::text from private.my_businesses('{admin,driver,client}') as id)
);

-- ---------------------------------------------------------------------------
-- Policies: reading only
-- ---------------------------------------------------------------------------

-- The price lists of the locations a client's user may see.
create function private.my_price_lists()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select coalesce(l.price_list_id, c.price_list_id)
  from public.locations l
  join public.clients c on c.id = l.client_id
  where l.id in (select private.my_locations())
$$;
revoke execute on function private.my_price_lists() from public, anon;
grant execute on function private.my_price_lists() to authenticated;

grant select on
  public.categories, public.products, public.price_lists, public.price_list_items,
  public.orders, public.order_items, public.order_submissions
to authenticated;

create policy "Members read categories" on public.categories for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver,client}')));

create policy "Members read products" on public.products for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver,client}')));

create policy "The office reads every price list, a client's user their own" on public.price_lists for select to authenticated
using (business_id in (select private.my_businesses('{admin}')) or id in (select private.my_price_lists()));

create policy "The office reads every price, a client's user their own" on public.price_list_items for select to authenticated
using (business_id in (select private.my_businesses('{admin}')) or price_list_id in (select private.my_price_lists()));

create policy "Staff read every order, a client's user those of their locations" on public.orders for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')) or location_id in (select private.my_locations()));

create policy "Staff read every line, a client's user those of their locations" on public.order_items for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')) or location_id in (select private.my_locations()));

create policy "A send is found by whoever can read its order" on public.order_submissions for select to authenticated
using (order_id in (select o.id from public.orders o));
