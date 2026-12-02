-- Consent to receive text messages (decided 2026-12-01): US carriers register a business's texting
-- only when people agree to it on a page or screen with a box never ticked in advance, and they may
-- ask for the record. Two kinds, agreed apart: texts about orders (sign-in codes, confirmations,
-- changes, reminders, deliveries, replies), and news and offers. Each time someone agrees or
-- withdraws, one row is kept with the exact wording they saw; nothing is changed or removed, so
-- the latest row for a phone and kind is what holds, and the rows before it are the history.
--
-- Rows come from the public opt-in page (anyone, by phone number, for the business whose address
-- the page is on), from a signed-in person's notification settings, from a STOP or START text, or
-- from the office recording what a customer said. Only the server writes them.

create table public.sms_consents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- E.164, as texts are sent: +1 and ten digits for the US.
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  -- The person, when it was a signed-in person who agreed.
  membership_id uuid references public.memberships (id) on delete set null,
  kind text not null check (kind in ('orders', 'marketing')),
  granted boolean not null,
  -- The words shown beside the box, kept as proof of what was agreed to.
  wording text not null check (length(wording) between 1 and 1000),
  language text not null check (language in ('en', 'es')),
  source text not null check (source in ('opt_in_page', 'app', 'keyword', 'office')),
  created_at timestamptz not null default now()
);
create index sms_consents_latest on public.sms_consents (business_id, phone, kind, created_at desc);
alter table public.sms_consents enable row level security;

-- The office reads its business's record; a person reads their own.
create policy sms_consents_read on public.sms_consents for select to authenticated using (
  business_id in (select private.businesses_where('clients.manage'))
  or membership_id in (select m.id from public.memberships m where m.user_id = (select auth.uid()) and m.removed_at is null)
);

-- Keeps one consent answer. From the public page there is no person, so the business comes from the
-- page's address and a phone may give at most 10 answers a day; a signed-in person answers for
-- their own membership only.
create function public.record_sms_consent(
  p_business uuid, p_phone text, p_kind text, p_granted boolean, p_wording text, p_language text,
  p_source text, p_membership uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  today_count integer;
  new_id uuid;
begin
  if p_membership is not null and not exists (
    select 1 from public.memberships m where m.id = p_membership and m.business_id = p_business and m.removed_at is null
  ) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select count(*) into today_count from public.sms_consents c
  where c.business_id = p_business and c.phone = p_phone and c.created_at > now() - interval '1 day';
  if today_count >= 10 then raise exception 'too_many' using errcode = 'P0001'; end if;
  insert into public.sms_consents (business_id, phone, membership_id, kind, granted, wording, language, source)
  values (p_business, p_phone, p_membership, p_kind, p_granted, p_wording, p_language, p_source)
  returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.record_sms_consent(uuid, text, text, boolean, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.record_sms_consent(uuid, text, text, boolean, text, text, text, uuid) to service_role;

-- What holds now for a phone: the latest answer of each kind.
create function private.sms_consent_now(p_business uuid, p_phone text, p_kind text)
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((
    select c.granted from public.sms_consents c
    where c.business_id = p_business and c.phone = p_phone and c.kind = p_kind
    order by c.created_at desc, c.id desc limit 1
  ), false)
$$;
