-- A favorite that sends on its own (owner, 2026-12-09; core/scheduledSends.ts). Only where the business
-- allows it (the autoSend feature). Who turned it on is kept: the order goes in their name, as theirs
-- would, and their right to order there is checked again each time. Each day it is due has one send,
-- kept for the location's people (and the office) to look up: told, held and asked, sent, or not sent
-- and why. The notification clock writes the sends with the server's key; people answer through
-- answer_scheduled_send.

alter table public.favorite_orders
  add column auto_send boolean not null default false,
  add column auto_send_by uuid,
  add column auto_send_by_name text,
  add column auto_send_changed_at timestamptz,
  -- Everyone who orders for the location has been told it now sends on its own.
  -- A favorite whose days are taken away keeps the setting, and never comes due.
  add column auto_send_told boolean not null default true;

create table public.scheduled_sends (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  -- Kept, with its name, after the favorite is removed.
  favorite_id uuid references public.favorite_orders (id) on delete set null,
  favorite_name text not null,
  day date not null,
  delivery_date date,
  status text not null check (status in ('heads_up', 'held', 'sent', 'not_sent')),
  reason text check (reason in ('already_ordered', 'product_gone', 'answered_no', 'stopped', 'no_answer', 'not_today', 'turned_off', 'no_delivery_day', 'cutoff_passed', 'cannot_order')),
  reference text,
  existing_reference text,
  set_by_name text not null,
  -- Who was told or asked: [{ "name": "...", "channels": ["in_app", "email"] }], and when.
  asked jsonb not null default '[]',
  asked_at timestamptz,
  answered_by_name text,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (favorite_id, day)
);
create index scheduled_sends_location on public.scheduled_sends (location_id, day desc);

comment on table public.scheduled_sends is 'One per favorite and day it was set to send on its own: told, held, sent or not sent, and why.';

alter table public.scheduled_sends enable row level security;
grant select on public.scheduled_sends to authenticated;
create policy "A location's people and the business's staff read its scheduled sends" on public.scheduled_sends for select to authenticated
  using (business_id in (select private.my_businesses('{admin}')) or location_id in (select private.my_locations()));

-- The order a send made shows it was sent on a schedule, and who set it.
alter table public.orders add column scheduled_send_id uuid references public.scheduled_sends (id) on delete set null;

create function private.rewrite_function(p_schema text, p_name text, p_old text, p_new text) returns void language plpgsql as $$
declare definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = p_schema and p.proname = p_name;
  if definition is null then raise exception 'Function %.% not found', p_schema, p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function %.% does not hold the expected text exactly once', p_schema, p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

-- Recorded in the audit log like every other change.
select private.rewrite_function('private', 'audit_action_ok',
  $old$    -- Routes and printers$old$,
  $new$    -- Favorites that send on their own
    'set_favorite_auto_send', 'answer_scheduled_send',
    -- Routes and printers$new$);

-- One event in Notifications and events, "Sends on its own", and its four notices: told it now sends
-- on its own, told an hour before, held and asked, not sent.
select private.rewrite_function('private', 'order_event_ok',
  $old$'order_reminder', 'favorite_ready',$old$,
  $new$'order_reminder', 'favorite_ready', 'scheduled_send',$new$);
select private.rewrite_function('private', 'notification_event_ok',
  $old$    'order_reminder', 'favorite_ready',$old$,
  $new$    'order_reminder', 'favorite_ready', 'favorite_auto_on', 'favorite_heads_up', 'favorite_held', 'favorite_not_sent',$new$);

drop function private.rewrite_function(text, text, text, text);

-- The person's membership at a location's client, when they may place orders there; else refused.
create function private.ordering_member(p_user uuid, p_location uuid)
returns public.memberships
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_business uuid := private.ordering_business(p_user, p_location);
  who public.memberships;
begin
  select m.* into who from public.memberships m join public.locations l on l.id = p_location
  where m.user_id = p_user and m.business_id = v_business and m.client_id = l.client_id and m.removed_at is null
  limit 1;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  return who;
end;
$$;
revoke execute on function private.ordering_member(uuid, uuid) from public, anon, authenticated;

-- On or off. On needs days; who turned it on is who it sends as, and everyone is told again.
create function public.set_favorite_auto_send(p_user uuid, p_via text, p_id uuid, p_on boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  kept public.favorite_orders;
  who public.memberships;
begin
  select * into kept from public.favorite_orders where id = p_id for update;
  if not found then raise exception 'stale' using errcode = 'P0001'; end if;
  who := private.ordering_member(p_user, kept.location_id);
  if p_on and cardinality(kept.days) = 0 then
    raise exception 'invalid' using errcode = 'P0001', detail = 'Give it days first.';
  end if;
  if kept.auto_send = p_on and (not p_on or kept.auto_send_by = p_user) then return; end if;
  update public.favorite_orders set
    auto_send = p_on,
    auto_send_by = case when p_on then p_user else auto_send_by end,
    auto_send_by_name = case when p_on then who.name else auto_send_by_name end,
    auto_send_changed_at = now(),
    auto_send_told = not p_on,
    updated_at = now()
  where id = p_id;
  -- Turned off, today's send already told of or asking is over too.
  if not p_on then
    update public.scheduled_sends set status = 'not_sent', reason = 'turned_off', answered_by_name = who.name, answered_at = now(), updated_at = now()
    where favorite_id = p_id and status in ('heads_up', 'held');
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (kept.business_id, who.id, p_via, 'set_favorite_auto_send', 'favorite', p_id, jsonb_build_object('on', p_on, 'name', kept.name));
end;
$$;

-- A favorite removed: a send of it told of or asking is over, and kept with the favorite's name.
create function private.favorite_removed_sends() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.scheduled_sends set status = 'not_sent', reason = 'turned_off', updated_at = now()
  where favorite_id = old.id and status in ('heads_up', 'held');
  return old;
end;
$$;
revoke execute on function private.favorite_removed_sends() from public, anon, authenticated;
create trigger favorite_removed_sends before delete on public.favorite_orders
  for each row execute function private.favorite_removed_sends();

-- A person's answer to a send: a held one sent ("send", with the order it made) or not ("dont_send");
-- one told of stopped ("stop"); or the schedule stopped ("stop_schedule"), which stops today's too.
create function public.answer_scheduled_send(p_user uuid, p_via text, p_send uuid, p_answer text, p_reference text)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  kept public.scheduled_sends;
  who public.memberships;
  v_order uuid;
begin
  select * into kept from public.scheduled_sends where id = p_send for update;
  if not found then raise exception 'stale' using errcode = 'P0001'; end if;
  who := private.ordering_member(p_user, kept.location_id);
  if p_answer = 'stop_schedule' then
    if kept.favorite_id is not null then
      update public.favorite_orders set auto_send = false, auto_send_changed_at = now(), updated_at = now() where id = kept.favorite_id and auto_send;
    end if;
    if kept.status in ('heads_up', 'held') then
      update public.scheduled_sends set status = 'not_sent', reason = 'stopped', answered_by_name = who.name, answered_at = now(), updated_at = now() where id = p_send;
    end if;
  elsif p_answer = 'stop' and kept.status = 'heads_up' then
    update public.scheduled_sends set status = 'not_sent', reason = 'stopped', answered_by_name = who.name, answered_at = now(), updated_at = now() where id = p_send;
  elsif p_answer = 'dont_send' and kept.status = 'held' then
    update public.scheduled_sends set status = 'not_sent', reason = 'answered_no', answered_by_name = who.name, answered_at = now(), updated_at = now() where id = p_send;
  elsif p_answer = 'send' and kept.status = 'held' and p_reference is not null then
    select o.id into v_order from public.orders o where o.location_id = kept.location_id and o.reference = p_reference;
    if v_order is null then raise exception 'invalid' using errcode = 'P0001'; end if;
    update public.scheduled_sends set status = 'sent', reason = null, reference = p_reference, answered_by_name = who.name, answered_at = now(), updated_at = now() where id = p_send;
    update public.orders set scheduled_send_id = p_send where id = v_order;
  elsif kept.status in ('sent', 'not_sent') then
    -- Answered already, by someone else or the clock: what happened is in the send.
    raise exception 'stale' using errcode = 'P0001';
  else
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (kept.business_id, who.id, p_via, 'answer_scheduled_send', 'scheduled_send', p_send, jsonb_build_object('answer', p_answer, 'name', kept.favorite_name, 'day', kept.day));
  return (select status from public.scheduled_sends where id = p_send);
end;
$$;

revoke execute on function public.set_favorite_auto_send(uuid, text, uuid, boolean), public.answer_scheduled_send(uuid, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_favorite_auto_send(uuid, text, uuid, boolean), public.answer_scheduled_send(uuid, text, uuid, text, text) to service_role;
