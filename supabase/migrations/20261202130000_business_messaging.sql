-- How each business sends and receives messages, and its keys to outside services (owner,
-- 2026-12-02). Until now one set of project-wide values served every business (the Votel key, the
-- sender, the reply-to, the Google key). Each business now has its own, so a new business is set
-- up with data, never code, and each pays its own providers.
--
-- Only Stellara's staff (platform_owners) set these: a business's own office cannot move its
-- messages to another account. Every change is in the audit log; a key's value never is.
--
-- The table holds nothing secret. Keys live in Supabase Vault, encrypted, one secret per business
-- and kind, named `business/<business id>/<kind>`. They belong to this project: a business moved
-- to another project has its keys entered again there.

-- What the server checks before reading or writing messaging settings: a Stellara staff member.
create function private.platform_owner(p_user uuid)
returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if not exists (select 1 from public.platform_owners o where o.user_id = p_user) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
end;
$$;

create table public.business_messaging (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  provider text not null default 'votel' check (provider in ('votel')),
  -- What the provider needs to send and receive for this business (for Votel: its account id and
  -- its email, text and WhatsApp channel ids). Checked in code per provider (core/messaging.ts),
  -- so another provider is new data, not a new column.
  provider_settings jsonb not null default '{}' check (jsonb_typeof(provider_settings) = 'object'),
  -- The number texts and WhatsApp messages go out from (E.164).
  sending_number text check (sending_number ~ '^\+[1-9][0-9]{7,14}$'),
  -- Email: who it is from, and where replies go.
  email_from_address text check (length(email_from_address) between 3 and 254),
  email_from_name text check (length(email_from_name) between 1 and 100),
  reply_to text check (length(reply_to) between 3 and 254),
  -- Whether the keys last worked: set by "Test connection" and by a send the provider refused.
  health text not null default 'unknown' check (health in ('unknown', 'ok', 'needs_attention')),
  health_detail text check (length(health_detail) <= 300),
  health_checked_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.business_messaging enable row level security;

-- The business's settings managers read their own row (nothing in it is secret).
create policy business_messaging_read on public.business_messaging for select to authenticated using (
  business_id in (select private.businesses_where('settings.manage'))
);

create function private.touch_business_messaging()
returns trigger
language plpgsql
set search_path = ''
as $$ begin new.updated_at := now(); return new; end; $$;
create trigger business_messaging_touched before update on public.business_messaging
  for each row execute function private.touch_business_messaging();

-- Sets a business's messaging settings (all of them, as the screen or an agent sends them).
create function public.set_business_messaging(
  p_user uuid, p_via text, p_business uuid, p_provider text, p_provider_settings jsonb,
  p_sending_number text, p_email_from_address text, p_email_from_name text, p_reply_to text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  before jsonb;
begin
  perform private.platform_owner(p_user);
  select to_jsonb(m) - 'updated_at' into before from public.business_messaging m where m.business_id = p_business;
  insert into public.business_messaging (business_id, provider, provider_settings, sending_number, email_from_address, email_from_name, reply_to)
  values (p_business, p_provider, p_provider_settings, p_sending_number, p_email_from_address, p_email_from_name, p_reply_to)
  on conflict (business_id) do update set
    provider = excluded.provider, provider_settings = excluded.provider_settings, sending_number = excluded.sending_number,
    email_from_address = excluded.email_from_address, email_from_name = excluded.email_from_name, reply_to = excluded.reply_to,
    health = 'unknown', health_detail = null, health_checked_at = null;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, null, p_via, 'set_business_messaging', 'business', p_business,
    jsonb_build_object('before', before, 'by_platform_owner', p_user));
end;
$$;
revoke execute on function public.set_business_messaging(uuid, text, uuid, text, jsonb, text, text, text, text) from public, anon, authenticated;
grant execute on function public.set_business_messaging(uuid, text, uuid, text, jsonb, text, text, text, text) to service_role;

-- Sets or replaces one of a business's keys. The audit log records that it changed, never the value.
create function public.set_business_secret(p_user uuid, p_via text, p_business uuid, p_kind text, p_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret_name text := 'business/' || p_business::text || '/' || p_kind;
  existing uuid;
begin
  perform private.platform_owner(p_user);
  if p_kind not in ('votel_api_key', 'votel_webhook_secret', 'google_places_key') then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if p_value is null or length(p_value) not between 8 and 4000 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.businesses b where b.id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select s.id into existing from vault.secrets s where s.name = secret_name;
  if existing is null then
    perform vault.create_secret(p_value, secret_name, 'Key of one business, set by Stellara');
  else
    perform vault.update_secret(existing, p_value);
  end if;
  update public.business_messaging set health = 'unknown', health_detail = null, health_checked_at = null
  where business_id = p_business;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, null, p_via, case when existing is null then 'add_business_secret' else 'replace_business_secret' end,
    'business', p_business, jsonb_build_object('kind', p_kind, 'by_platform_owner', p_user));
end;
$$;
revoke execute on function public.set_business_secret(uuid, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_business_secret(uuid, text, uuid, text, text) to service_role;

-- A business's key of one kind, for the server's adapters (Votel sends, the inbound webhook,
-- Google). Null when it has none: the caller falls back to the project-wide value or refuses.
create function public.business_secret(p_business uuid, p_kind text)
returns text
language sql stable
security definer
set search_path = ''
as $$
  select s.decrypted_secret from vault.decrypted_secrets s
  where s.name = 'business/' || p_business::text || '/' || p_kind
    and p_kind in ('votel_api_key', 'votel_webhook_secret', 'google_places_key')
  limit 1
$$;
revoke execute on function public.business_secret(uuid, text) from public, anon, authenticated;
grant execute on function public.business_secret(uuid, text) to service_role;

-- Which keys a business has, never their values: for the console and "Test connection".
create function public.business_secrets_present(p_business uuid)
returns table (kind text, present boolean)
language sql stable
security definer
set search_path = ''
as $$
  select k.kind, exists (select 1 from vault.secrets s where s.name = 'business/' || p_business::text || '/' || k.kind)
  from unnest(array['votel_api_key', 'votel_webhook_secret', 'google_places_key']) as k(kind)
$$;
revoke execute on function public.business_secrets_present(uuid) from public, anon, authenticated;
grant execute on function public.business_secrets_present(uuid) to service_role;

-- Whether a business's keys last worked, from "Test connection" or a refused send.
create function public.record_messaging_health(p_business uuid, p_health text, p_detail text)
returns void
language sql
set search_path = ''
as $$
  update public.business_messaging
  set health = p_health, health_detail = left(p_detail, 300), health_checked_at = now()
  where business_id = p_business and p_health in ('ok', 'needs_attention')
$$;
revoke execute on function public.record_messaging_health(uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_messaging_health(uuid, text, text) to service_role;
