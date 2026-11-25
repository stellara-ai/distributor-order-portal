-- Businesses, their clients and locations, who may sign in, and who did what.
--
-- Every table carries business_id and has row-level security. The app only reads:
-- no table grants insert, update or delete to a signed-in user. Every change goes
-- through a use case on the server, which checks the role and writes the audit log.
-- Foreign keys carry business_id too, so a row can never point into another business.

-- ---------------------------------------------------------------------------
-- What new tables and functions start with (instead of the dashboard settings)
-- ---------------------------------------------------------------------------

-- New tables, sequences and functions are closed to the app until a migration grants access.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- A table made without row-level security gets it at once.
create function private.enable_row_level_security()
returns event_trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  made record;
begin
  for made in
    select * from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table', 'partitioned table')
      and schema_name = 'public'
  loop
    execute format('alter table if exists %s enable row level security', made.object_identity);
  end loop;
end;
$$;

create event trigger ensure_row_level_security
on ddl_command_end
when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
execute function private.enable_row_level_security();

-- ---------------------------------------------------------------------------
-- Businesses
-- ---------------------------------------------------------------------------

-- What everyone who belongs to a business may read.
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  address text[] not null default '{}' check (cardinality(address) <= 4),
  email text not null default '' check (char_length(email) <= 254),
  phone text not null default '' check (char_length(phone) <= 40),
  -- Colours and logo paths. Read through the app's own checks: only six-digit hex codes reach the page.
  branding jsonb not null default '{}' check (jsonb_typeof(branding) = 'object'),
  time_zone text not null default 'America/New_York',
  -- 0 is Sunday.
  delivery_weekdays smallint[] not null default '{0,1,2,3,4,5,6}'
    check (delivery_weekdays <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(delivery_weekdays) > 0),
  -- The times chefs may ask for; null means only a day.
  delivery_times jsonb,
  -- Orders sent later than this are for the day after. Null means no cutoff.
  order_cutoff time,
  default_document_language text not null default 'en' check (default_document_language in ('en', 'es')),
  created_at timestamptz not null default now()
);

-- What only the business's office may read.
create table public.business_settings (
  business_id uuid primary key references public.businesses (id) on delete restrict,
  numbering text not null default 'shared' check (numbering in ('shared', 'per_client')),
  -- Null until the starting number is set at go-live: nothing can be invoiced before.
  next_invoice_number bigint check (next_invoice_number > 0),
  next_credit_memo_number bigint not null default 1 check (next_credit_memo_number > 0),
  correction_method text not null default 'void_and_replace' check (correction_method in ('void_and_replace', 'revise', 'ask')),
  invoice_options jsonb not null default '{}' check (jsonb_typeof(invoice_options) = 'object'),
  credit_settings jsonb not null default '{}' check (jsonb_typeof(credit_settings) = 'object'),
  accountant jsonb not null default '{}' check (jsonb_typeof(accountant) = 'object'),
  -- On, an invoice goes to the default printer when the time to undo passes.
  print_automatically boolean not null default false
);

-- The addresses each business's copy of the app is served from.
create table public.business_domains (
  host text primary key check (host = lower(host) and host ~ '^[a-z0-9.-]{3,253}$'),
  business_id uuid not null references public.businesses (id) on delete cascade
);
create index on public.business_domains (business_id);

-- ---------------------------------------------------------------------------
-- Clients and locations
-- ---------------------------------------------------------------------------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 120),
  billing_address text[] not null default '{}' check (cardinality(billing_address) <= 3),
  delivery_mode text not null default 'paper' check (delivery_mode in ('paper', 'electronic')),
  document_language text check (document_language in ('en', 'es')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, business_id)
);
create unique index on public.clients (business_id, lower(name));

-- What only the office may read about a client.
create table public.client_settings (
  client_id uuid primary key,
  business_id uuid not null,
  billing_contacts jsonb not null default '[]' check (jsonb_typeof(billing_contacts) = 'array'),
  -- Used when the business numbers invoices per client.
  invoice_prefix text check (invoice_prefix ~ '^[A-Z0-9]{1,8}$'),
  next_invoice_number bigint check (next_invoice_number > 0),
  foreign key (client_id, business_id) references public.clients (id, business_id) on delete cascade
);
create unique index on public.client_settings (business_id, invoice_prefix);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  client_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  address text[] not null default '{}' check (cardinality(address) <= 3),
  -- Null takes the client's.
  delivery_mode text check (delivery_mode in ('paper', 'electronic')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (client_id, business_id) references public.clients (id, business_id) on delete restrict,
  unique (id, business_id),
  unique (id, client_id, business_id)
);
create index on public.locations (business_id);
create unique index on public.locations (client_id, lower(name));

-- The people the business deals with at a location. They may never sign in.
create table public.location_contacts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  location_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  role text not null check (role in ('orders', 'receives', 'billing')),
  email text check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 40),
  approved_signer boolean not null default false,
  added_at_delivery boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete cascade,
  unique (id, business_id)
);
create index on public.location_contacts (location_id);
create index on public.location_contacts (business_id);

-- ---------------------------------------------------------------------------
-- Who may sign in, and to what
-- ---------------------------------------------------------------------------

-- A user's place in one business. Removing it (removed_at) ends their access at once and keeps their name on what they did.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  role text not null check (role in ('admin', 'driver', 'client')),
  -- Only a client's user has a client, and all of its locations or the ones listed in membership_locations.
  client_id uuid,
  all_locations boolean not null default false,
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) between 3 and 254),
  phone text check (char_length(phone) <= 40),
  language text not null default 'en' check (language in ('en', 'es')),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  check ((role = 'client') = (client_id is not null)),
  check (role = 'client' or not all_locations),
  foreign key (client_id, business_id) references public.clients (id, business_id) on delete restrict,
  unique (id, business_id),
  unique (id, client_id, business_id)
);
create unique index on public.memberships (business_id, user_id) where removed_at is null;
create index on public.memberships (user_id);

create table public.membership_locations (
  membership_id uuid not null,
  location_id uuid not null,
  client_id uuid not null,
  business_id uuid not null,
  primary key (membership_id, location_id),
  -- Both keys name the client, so a user can only be given locations of their own client.
  foreign key (membership_id, client_id, business_id) references public.memberships (id, client_id, business_id) on delete cascade,
  foreign key (location_id, client_id, business_id) references public.locations (id, client_id, business_id) on delete cascade
);
create index on public.membership_locations (location_id);

-- Stellara's own staff, who create businesses. The one table without a business.
create table public.platform_owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- Written by every use case, never changed.
create table public.audit_log (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete restrict,
  at timestamptz not null default now(),
  membership_id uuid,
  -- The screen, an AI app by its name, or the system itself.
  via text not null check (char_length(via) between 1 and 80),
  action text not null check (char_length(action) between 1 and 80),
  entity text not null check (char_length(entity) between 1 and 40),
  entity_id uuid,
  details jsonb not null default '{}',
  foreign key (membership_id, business_id) references public.memberships (id, business_id) on delete restrict
);
create index on public.audit_log (business_id, at desc);
create index on public.audit_log (entity_id);
revoke update, delete, truncate on public.audit_log from service_role;

-- ---------------------------------------------------------------------------
-- What the signed-in user may see
--
-- These read memberships as their owner, so a policy can use them without asking the
-- policies of memberships again. They answer only about the user who is signed in.
-- ---------------------------------------------------------------------------

-- The businesses where the user holds one of these roles.
create function private.my_businesses(roles text[])
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.business_id from public.memberships m
  where m.user_id = (select auth.uid()) and m.removed_at is null and m.role = any (roles)
$$;

-- The clients whose user they are.
create function private.my_clients()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.client_id from public.memberships m
  where m.user_id = (select auth.uid()) and m.removed_at is null and m.role = 'client'
$$;

-- The locations they may see as a client's user.
create function private.my_locations()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select l.id
  from public.memberships m
  join public.locations l on l.client_id = m.client_id and l.business_id = m.business_id
  where m.user_id = (select auth.uid()) and m.removed_at is null and m.role = 'client'
    and (
      m.all_locations
      or exists (select 1 from public.membership_locations ml where ml.membership_id = m.id and ml.location_id = l.id)
    )
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.my_businesses(text[]), private.my_clients(), private.my_locations() to authenticated;

-- ---------------------------------------------------------------------------
-- Policies: reading only
-- ---------------------------------------------------------------------------

alter table public.businesses enable row level security;
alter table public.business_settings enable row level security;
alter table public.business_domains enable row level security;
alter table public.clients enable row level security;
alter table public.client_settings enable row level security;
alter table public.locations enable row level security;
alter table public.location_contacts enable row level security;
alter table public.memberships enable row level security;
alter table public.membership_locations enable row level security;
alter table public.platform_owners enable row level security;
alter table public.audit_log enable row level security;

grant select on
  public.businesses, public.business_settings, public.business_domains, public.clients, public.client_settings,
  public.locations, public.location_contacts, public.memberships, public.membership_locations,
  public.platform_owners, public.audit_log
to authenticated;

create policy "Members read their business" on public.businesses for select to authenticated
using (id in (select private.my_businesses('{admin,driver,client}')));

create policy "The office reads its settings" on public.business_settings for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

create policy "The office reads its domains" on public.business_domains for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

create policy "Staff read every client, a client's user their own" on public.clients for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')) or id in (select private.my_clients()));

create policy "The office reads client settings" on public.client_settings for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

create policy "Staff read every location, a client's user those they are given" on public.locations for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')) or id in (select private.my_locations()));

create policy "Staff read contacts" on public.location_contacts for select to authenticated
using (business_id in (select private.my_businesses('{admin,driver}')));

create policy "Everyone reads their own membership, the office all" on public.memberships for select to authenticated
using (
  (user_id = (select auth.uid()) and removed_at is null)
  or business_id in (select private.my_businesses('{admin}'))
);

create policy "Everyone reads their own locations, the office all" on public.membership_locations for select to authenticated
using (
  business_id in (select private.my_businesses('{admin}'))
  or membership_id in (
    select m.id from public.memberships m where m.user_id = (select auth.uid()) and m.removed_at is null
  )
);

create policy "A platform owner knows they are one" on public.platform_owners for select to authenticated
using (user_id = (select auth.uid()));

create policy "The office reads the audit log" on public.audit_log for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));
