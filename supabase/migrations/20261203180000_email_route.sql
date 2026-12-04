-- Two ways to send a business's email (owner, 2026-12-03): straight through Votel's API (the
-- default) or through a Votel workflow started by a webhook. Which one is chosen per business in
-- `business_messaging.provider_settings.email_route` ('api' or 'workflow'); the app also turns to
-- the other on its own when the chosen one answers that it no longer exists. Nothing new in the
-- table: only a new kind of key, the workflow's webhook address, which works as a password (anyone
-- who has it can send email from the business), so it lives in Vault with the other keys.

create or replace function public.set_business_secret(p_user uuid, p_via text, p_business uuid, p_kind text, p_value text)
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
  if p_kind not in ('votel_api_key', 'votel_webhook_secret', 'votel_email_webhook', 'google_places_key') then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if p_value is null or length(p_value) not between 8 and 4000 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if p_kind = 'votel_email_webhook' and p_value !~ '^https://' then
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

create or replace function public.business_secret(p_business uuid, p_kind text)
returns text
language sql stable
security definer
set search_path = ''
as $$
  select s.decrypted_secret from vault.decrypted_secrets s
  where s.name = 'business/' || p_business::text || '/' || p_kind
    and p_kind in ('votel_api_key', 'votel_webhook_secret', 'votel_email_webhook', 'google_places_key')
  limit 1
$$;

create or replace function public.business_secrets_present(p_business uuid)
returns table (kind text, present boolean)
language sql stable
security definer
set search_path = ''
as $$
  select k.kind, exists (select 1 from vault.secrets s where s.name = 'business/' || p_business::text || '/' || k.kind)
  from unnest(array['votel_api_key', 'votel_webhook_secret', 'votel_email_webhook', 'google_places_key']) as k(kind)
$$;
