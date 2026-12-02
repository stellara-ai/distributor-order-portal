-- Channels per person (owner, 2026-12-02): the office offers each person the channels they may be
-- told on (email, phone alerts, texts, WhatsApp), and the person may silence any of them. Only the
-- in-app list is locked. Hearing by text is a personal choice, so it is set per person, not per
-- role or group. The business's own switches (Negocio → Avisos) stay, since it pays; the "who gets
-- it" groups added earlier today go.
--
-- A person starts with email and phone alerts; texts and WhatsApp only once the office offers them
-- (and, for texts, once the person agrees, as before).

alter table public.memberships
  add column channels text[] not null default array['email', 'push']
  check (channels <@ array['email', 'push', 'sms', 'whatsapp']);

-- The business's answers keep only on and off.
update public.business_settings s
set notification_options = jsonb_set(s.notification_options, '{channels}',
  coalesce((select jsonb_object_agg(c.key, c.value) from jsonb_each(s.notification_options -> 'channels') c where c.key not like '%.audiences'), '{}'))
where s.notification_options ? 'channels';

create function private.rewrite_function(p_name text, p_old text, p_new text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = p_name;
  if definition is null then raise exception 'Function % not found', p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function % does not hold the expected text exactly once', p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

select private.rewrite_function('save_business_settings', ', ''channels.email.audiences''', '');
select private.rewrite_function('save_business_settings', ', ''channels.push.audiences''', '');
select private.rewrite_function('save_business_settings', ', ''channels.sms.audiences''', '');
select private.rewrite_function('save_business_settings', ', ''channels.whatsapp.audiences''', '');

drop function private.rewrite_function(text, text, text);

-- The office offers a person their channels: whoever keeps the business's people for its own, whoever
-- keeps clients for a client's people. Kept in a fixed order, each once.
create function public.set_person_channels(p_user uuid, p_via text, p_business uuid, p_member uuid, p_channels text[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  target_client uuid;
  who uuid;
  wanted text[];
begin
  select m.client_id into target_client from public.memberships m
  where m.id = p_member and m.business_id = p_business and m.removed_at is null;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  who := private.require(p_user, p_business, case when target_client is null then 'team.manage' else 'clients.manage' end);
  if not (p_channels <@ array['email', 'push', 'sms', 'whatsapp']) then raise exception 'invalid' using errcode = 'P0001'; end if;
  wanted := array(select c from unnest(array['email', 'push', 'sms', 'whatsapp']) c where c = any (p_channels));

  update public.memberships m set channels = wanted where m.id = p_member;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'set_person_channels', 'membership', p_member, jsonb_build_object('channels', to_jsonb(wanted)));
end;
$$;
revoke execute on function public.set_person_channels(uuid, text, uuid, uuid, text[]) from public, anon, authenticated;
grant execute on function public.set_person_channels(uuid, text, uuid, uuid, text[]) to service_role;
