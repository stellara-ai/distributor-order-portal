-- Signing in by text (owner, 2026-12-09): on the sign-in page the person chooses "Text me a code"
-- or "Email me a code". Supabase Auth still makes, limits and checks every code; this keeps only
-- the choice, for a few minutes, so the Send Email hook texts the next code to that address instead
-- of emailing it. One row per business (whose page it was) and address. Only the server's key reads
-- or writes it: nobody signed in or not may.

create table public.sign_in_choices (
  business_id uuid not null references public.businesses (id) on delete cascade,
  email text not null check (email = lower(email) and length(email) between 3 and 320),
  until timestamptz not null,
  primary key (business_id, email)
);

alter table public.sign_in_choices enable row level security;
revoke all on table public.sign_in_choices from public, anon, authenticated;

comment on table public.sign_in_choices is
  'A sign-in code asked for by text: the hook texts the next code for this address, from this business''s number, until the row ends. Server only.';
