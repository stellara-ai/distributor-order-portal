-- Notifications and events (owner, 2026-12-07; docs/events-plan.md). One list of events, as an
-- order's history shows them, with what each level decides: the order page, Show who (customers),
-- who on the team it goes to, and the channels. A level that sets nothing follows the one above it:
-- location, client, business, then the app's starting values (core/events.ts). Each person opts out
-- of In-app and Email and in to SMS, WhatsApp and Push. This replaces the business's and the
-- location's notice switches, which are copied here first so nothing changes for anyone today.

create function private.order_event_ok(p_event text) returns boolean language sql immutable set search_path = '' as $$
  select p_event in ('ordered', 'changed', 'products_changed', 'day_changed', 'cancel_asked', 'kept', 'canceled', 'canceled_by_business',
    'invoiced', 'invoice_undone', 'invoice_corrected', 'delivered', 'signed_for_you', 'payment', 'payment_taken_off', 'credit',
    'not_invoiced', 'order_reminder', 'favorite_ready')
$$;

create function private.event_setting_ok(p_setting text) returns boolean language sql immutable set search_path = '' as $$
  select p_setting in ('page', 'who', 'office', 'drivers', 'in_app', 'email', 'sms', 'whatsapp', 'push')
$$;

-- The event an audit action belongs to (core/events.ts, eventOfStep).
create function private.event_of_step(p_action text) returns text language sql immutable set search_path = '' as $$
  select case
    when p_action = 'submit_order' then 'ordered'
    when p_action = 'change_order' then 'changed'
    when p_action in ('edit_line', 'add_line') then 'products_changed'
    when p_action = 'move_delivery' then 'day_changed'
    when p_action in ('ask_to_cancel', 'withdraw_cancel') then 'cancel_asked'
    when p_action = 'keep_order' then 'kept'
    when p_action = 'cancel_order' then 'canceled'
    when p_action = 'office_cancel' then 'canceled_by_business'
    when p_action in ('confirm_order', 'issue_invoice') then 'invoiced'
    when p_action = 'undo_confirm' then 'invoice_undone'
    when p_action in ('void_invoice', 'open_revision', 'reissue_invoice', 'revise_invoice') then 'invoice_corrected'
    when p_action = 'record_delivery' then 'delivered'
    when p_action = 'payment_applied' then 'payment'
    when p_action = 'payment_reversed' then 'payment_taken_off'
    when p_action in ('credit_memo_issued', 'credit_memo_voided') then 'credit'
  end
$$;

-- The app's starting values for the order page and Show who (core/events.ts, appStart; a test
-- reads this list against it). Channels are the sender's, in code.
create function private.event_start(p_side text, p_event text, p_setting text) returns boolean language sql immutable set search_path = '' as $$
  select case
    when p_setting = 'who' then false
    when p_setting <> 'page' then false
    when p_side = 'customers' and p_event in ('invoice_undone', 'payment', 'payment_taken_off') then false
    else true
  end
$$;

create table public.event_settings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- Both empty: the business's own answer. A client's, or a location's: never both.
  client_id uuid references public.clients (id) on delete cascade,
  location_id uuid references public.locations (id) on delete cascade,
  side text not null check (side in ('team', 'customers')),
  event text not null check (private.order_event_ok(event)),
  setting text not null check (private.event_setting_ok(setting)),
  value boolean not null,
  changed_at timestamptz not null default now(),
  check (client_id is null or location_id is null),
  -- Only the business decides for its own team.
  check (side = 'customers' or (client_id is null and location_id is null)),
  check (setting <> 'who' or side = 'customers'),
  check (setting not in ('office', 'drivers') or side = 'team'),
  unique nulls not distinct (business_id, client_id, location_id, side, event, setting)
);
create index on public.event_settings (location_id) where location_id is not null;
create index on public.event_settings (client_id) where client_id is not null;
alter table public.event_settings enable row level security;
create policy "The office reads its business's events" on public.event_settings for select to authenticated
  using (business_id in (select private.my_businesses(array['admin'])));
grant select on public.event_settings to authenticated;
grant all on public.event_settings to service_role;

-- A person's own choices: on or off for an event on a channel. None: In-app and Email follow the
-- event, SMS, WhatsApp and Push wait for them.
create table public.event_choices (
  business_id uuid not null references public.businesses (id) on delete cascade,
  membership_id uuid not null references public.memberships (id) on delete cascade,
  event text not null check (private.order_event_ok(event)),
  channel text not null check (channel in ('in_app', 'email', 'sms', 'whatsapp', 'push')),
  value boolean not null,
  primary key (membership_id, event, channel)
);
alter table public.event_choices enable row level security;
create policy "A person reads their own choices" on public.event_choices for select to authenticated
  using (membership_id in (select private.my_memberships()));
grant select on public.event_choices to authenticated;
grant all on public.event_choices to service_role;

-- "Tell everyone at the location" gains the client's level: location, client, business.
alter table public.clients add column client_notify_everyone boolean;

-- One answer through the levels: the location's, its client's, the business's, else the start.
create function private.event_on(p_business uuid, p_location uuid, p_side text, p_event text, p_setting text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.value from public.event_settings s where p_location is not null and s.location_id = p_location
       and s.side = p_side and s.event = p_event and s.setting = p_setting),
    (select s.value from public.event_settings s join public.locations l on l.client_id = s.client_id
     where p_location is not null and l.id = p_location and s.location_id is null
       and s.side = p_side and s.event = p_event and s.setting = p_setting),
    (select s.value from public.event_settings s where s.business_id = p_business and s.client_id is null and s.location_id is null
       and s.side = p_side and s.event = p_event and s.setting = p_setting),
    private.event_start(p_side, p_event, p_setting),
    false)
$$;
revoke all on function private.event_on(uuid, uuid, text, text, text) from public, anon;
grant execute on function private.event_on(uuid, uuid, text, text, text) to authenticated, service_role;

-- Today's answers, copied. Where two say different things, off wins, as it did.
create function private.copy_event(p_business uuid, p_client uuid, p_location uuid, p_event text, p_settings text[], p_value boolean)
returns void language sql set search_path = '' as $$
  insert into public.event_settings (business_id, client_id, location_id, side, event, setting, value)
  select p_business, p_client, p_location, 'customers', p_event, unnest(p_settings), p_value
  on conflict (business_id, client_id, location_id, side, event, setting) do update set value = public.event_settings.value and excluded.value
$$;

-- The events a business allowed or not, for the whole business or one location.
select private.copy_event(a.business_id, null, a.location_id, e.event, array['in_app', 'email', 'push'], a.allowed)
from public.notification_allowances a
join (values ('order_confirmed', 'invoiced'), ('order_changed_by_office', 'products_changed'), ('delivery_moved', 'day_changed'),
  ('order_delivered', 'delivered'), ('cancel_answered', 'kept'), ('cancel_answered', 'canceled'), ('invoice_corrected', 'invoice_corrected')) as e (old, event)
  on e.old = a.event
where a.allowed = false or a.location_id is not null;

-- Showing the office's changes: the order page, and their notification with it.
select private.copy_event(b.id, null, null, 'products_changed', array['page', 'in_app', 'email', 'push'], false)
from public.businesses b where not b.client_sees_changes;
select private.copy_event(l.business_id, null, l.id, 'products_changed', array['page', 'in_app', 'email', 'push'], l.client_sees_changes)
from public.locations l where l.client_sees_changes is not null;

-- Telling the signer.
select private.copy_event(b.id, null, null, 'signed_for_you', array['in_app', 'email', 'push'], false)
from public.businesses b where not b.tell_signer;
select private.copy_event(l.business_id, null, l.id, 'signed_for_you', array['in_app', 'email', 'push'], l.tell_signer)
from public.locations l where l.tell_signer is not null;

-- Payments in the history: shown where customers see their balances.
select private.copy_event(s.business_id, null, null, e.event, array['page'], true)
from public.business_settings s cross join (values ('payment'), ('payment_taken_off')) as e (event)
where s.payments ->> 'customersSee' = 'true';
select private.copy_event(s.business_id, s.client_id, null, e.event, array['page'], (s.payments ->> 'customersSee')::boolean)
from public.client_settings s cross join (values ('payment'), ('payment_taken_off')) as e (event)
where s.payments ->> 'customersSee' in ('true', 'false');

drop function private.copy_event(uuid, uuid, uuid, text, text[], boolean);

-- Each person's choices, by the event each notification now belongs to.
insert into public.event_choices (business_id, membership_id, event, channel, value)
select p.business_id, p.membership_id, e.event, p.channel, p.enabled
from public.notification_preferences p
join (values
  ('order_new', 'ordered'), ('driver_order_new', 'ordered'), ('order_changed_by_chef', 'changed'), ('driver_order_changed', 'changed'),
  ('driver_order_changed', 'products_changed'), ('order_changed_by_office', 'products_changed'), ('delivery_moved', 'day_changed'),
  ('driver_delivery_moved', 'day_changed'), ('cancel_requested', 'cancel_asked'), ('cancel_answered', 'kept'), ('cancel_answered', 'canceled'),
  ('driver_order_canceled', 'canceled'), ('driver_order_canceled', 'canceled_by_business'), ('order_canceled_by_office', 'canceled_by_business'),
  ('order_confirmed', 'invoiced'), ('invoice_issued', 'invoiced'), ('invoice_issued', 'invoice_corrected'), ('invoice_corrected', 'invoice_corrected'),
  ('order_delivered', 'delivered'), ('delivery_signed', 'delivered'), ('signed_for_you', 'signed_for_you'), ('order_not_invoiced', 'not_invoiced'),
  ('order_reminder', 'order_reminder'), ('favorite_ready', 'favorite_ready')) as e (old, event)
  on e.old = p.event
where p.channel in ('in_app', 'email', 'sms', 'whatsapp', 'push')
on conflict (membership_id, event, channel) do update set value = public.event_choices.value and excluded.value;

-- A person the office offered no email keeps none.
insert into public.event_choices (business_id, membership_id, event, channel, value)
select m.business_id, m.id, e.event, 'email', false
from public.memberships m
cross join unnest(array['ordered', 'changed', 'products_changed', 'day_changed', 'cancel_asked', 'kept', 'canceled', 'canceled_by_business',
  'invoiced', 'invoice_undone', 'invoice_corrected', 'delivered', 'signed_for_you', 'payment', 'payment_taken_off', 'credit',
  'not_invoiced', 'order_reminder', 'favorite_ready']) as e (event)
where m.removed_at is null and not ('email' = any (m.channels))
on conflict (membership_id, event, channel) do update set value = false;

-- Saving a level's answers: a list of { side, event, setting, value }, value null to follow the
-- level above again. The business's own: settings.manage; a client's or a location's: clients.manage.
create function public.save_event_settings(p_user uuid, p_via text, p_business uuid, p_client uuid, p_location uuid, p_changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid;
  change jsonb;
begin
  if p_client is not null and p_location is not null then raise exception 'invalid' using errcode = 'P0001'; end if;
  who := private.require(p_user, p_business, case when p_client is null and p_location is null then 'settings.manage' else 'clients.manage' end);
  if p_client is not null and not exists (select 1 from public.clients c where c.id = p_client and c.business_id = p_business)
    or p_location is not null and not exists (select 1 from public.locations l where l.id = p_location and l.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_changes) <> 'array' then raise exception 'invalid' using errcode = 'P0001'; end if;
  for change in select value from jsonb_array_elements(p_changes) loop
    if not (change ->> 'side' in ('team', 'customers') and private.order_event_ok(change ->> 'event') and private.event_setting_ok(change ->> 'setting'))
      or jsonb_typeof(change -> 'value') not in ('boolean', 'null')
      or (change ->> 'side' = 'team' and (p_client is not null or p_location is not null)) then
      raise exception 'invalid' using errcode = 'P0001';
    end if;
    if jsonb_typeof(change -> 'value') = 'null' then
      delete from public.event_settings s
      where s.business_id = p_business and s.client_id is not distinct from p_client and s.location_id is not distinct from p_location
        and s.side = change ->> 'side' and s.event = change ->> 'event' and s.setting = change ->> 'setting';
    else
      insert into public.event_settings (business_id, client_id, location_id, side, event, setting, value)
      values (p_business, p_client, p_location, change ->> 'side', change ->> 'event', change ->> 'setting', (change ->> 'value')::boolean)
      on conflict (business_id, client_id, location_id, side, event, setting) do update set value = excluded.value, changed_at = now();
    end if;
  end loop;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_event_settings', case when p_location is not null then 'location' when p_client is not null then 'client' else 'business' end,
    coalesce(p_location, p_client, p_business), jsonb_build_object('changes', p_changes));
end;
$$;
revoke all on function public.save_event_settings(uuid, text, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_event_settings(uuid, text, uuid, uuid, uuid, jsonb) to service_role;

-- Telling everyone at the location, or only whoever placed the order: the business's, a client's
-- or a location's answer; null follows the level above. The business's: settings.manage.
create function public.save_tell_everyone(p_user uuid, p_via text, p_business uuid, p_client uuid, p_location uuid, p_everyone boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid;
begin
  if p_client is not null and p_location is not null then raise exception 'invalid' using errcode = 'P0001'; end if;
  who := private.require(p_user, p_business, case when p_client is null and p_location is null then 'settings.manage' else 'clients.manage' end);
  if p_location is not null then
    update public.locations l set client_notify_everyone = p_everyone where l.id = p_location and l.business_id = p_business;
  elsif p_client is not null then
    update public.clients c set client_notify_everyone = p_everyone where c.id = p_client and c.business_id = p_business;
  else
    if p_everyone is null then raise exception 'invalid' using errcode = 'P0001'; end if;
    update public.businesses b set client_notify_everyone = p_everyone where b.id = p_business;
  end if;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_tell_everyone', case when p_location is not null then 'location' when p_client is not null then 'client' else 'business' end,
    coalesce(p_location, p_client, p_business), jsonb_build_object('everyone', p_everyone));
end;
$$;
revoke all on function public.save_tell_everyone(uuid, text, uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.save_tell_everyone(uuid, text, uuid, uuid, uuid, boolean) to service_role;

-- A person's own choice, null to follow the event again. Only their own membership.
create function public.set_event_choice(p_user uuid, p_business uuid, p_event text, p_channel text, p_value boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  mine uuid;
begin
  if not private.order_event_ok(p_event) or p_channel not in ('in_app', 'email', 'sms', 'whatsapp', 'push') then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  select m.id into mine from public.memberships m where m.user_id = p_user and m.business_id = p_business and m.removed_at is null;
  if mine is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if p_value is null then
    delete from public.event_choices c where c.membership_id = mine and c.event = p_event and c.channel = p_channel;
  else
    insert into public.event_choices (business_id, membership_id, event, channel, value) values (p_business, mine, p_event, p_channel, p_value)
    on conflict (membership_id, event, channel) do update set value = excluded.value;
  end if;
end;
$$;
revoke all on function public.set_event_choice(uuid, uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.set_event_choice(uuid, uuid, text, text, boolean) to service_role;

-- The signer is always kept on the delivery; whether they are told is the event's.
CREATE OR REPLACE FUNCTION public.record_delivery(p_user uuid, p_via text, p_reference text, p_location uuid, p_submit_key uuid, p_delivery jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  place public.locations;
  who public.memberships;
  o public.orders;
  invoice public.invoices;
  early public.deliveries;
  outcome text := p_delivery ->> 'outcome';
  under_early boolean := coalesce((p_delivery ->> 'use_early')::boolean, false);
  signer uuid;
  signer_user uuid;
  signer_name text := nullif(trim(p_delivery ->> 'signer_name'), '');
  signature text := p_delivery ->> 'signature_path';
  photo text := p_delivery ->> 'photo_path';
  folder text;
  may boolean;
  new_signer boolean := false;
  -- A new name's email, as typed on the business's device: shaped like an address, else none.
  signer_email text := case when trim(coalesce(p_delivery ->> 'signer_email', '')) ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then left(trim(p_delivery ->> 'signer_email'), 254) end;
  signed_for jsonb;
  made uuid;
  rules jsonb;
  said_reason text := nullif(trim(p_delivery ->> 'reason'), '');
  said_comment text := nullif(trim(p_delivery ->> 'comment'), '');
  said_check text := p_delivery ->> 'check_mode';
begin
  select * into place from public.locations l where l.id = p_location;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select coalesce(c.client_signing, b.client_signing) into may
  from public.clients c join public.businesses b on b.id = c.business_id where c.id = place.client_id;

  -- The office and drivers; a client's user of this location where clients sign.
  select m.* into who from public.memberships m
  where m.user_id = p_user and m.business_id = place.business_id and m.removed_at is null
    and (
      (m.client_id is null and private.can(p_user, place.business_id, 'deliveries.record'))
      or (m.client_id = place.client_id and may and private.can_at(p_user, place.business_id, place.id, 'deliveries.sign'))
    )
  for share of m;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  -- The same save, again or at the same time, gives what it first recorded.
  perform pg_advisory_xact_lock(hashtextextended(p_submit_key::text, 0));
  select d.id into made from public.deliveries d where d.submit_key = p_submit_key and d.location_id = place.id;
  if found then return made; end if;

  select * into o from public.orders x where x.business_id = place.business_id and x.location_id = place.id and x.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into invoice from public.invoices i where i.order_id = o.id and i.status = 'issued' and not i.imported;
  if not found then raise exception 'not_issued' using errcode = 'P0001'; end if;
  if o.status <> 'confirmed' then raise exception 'closed' using errcode = 'P0001'; end if;

  -- Whoever signs says whether it was delivered, any day; only the business marks it signed on paper.
  if who.client_id is not null and outcome = 'signed_on_paper' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- The signature given before delivery on the invoice issued now: one given before the order was
  -- last confirmed went with an invoice voided or revised since.
  select * into early from public.deliveries d
  where d.invoice_id = invoice.id and d.outcome = 'signed_early' and d.recorded_at >= o.confirmed_at
  order by d.recorded_at desc limit 1;
  if outcome = 'signed_early' and early.id is not null then raise exception 'closed' using errcode = 'P0001'; end if;
  if outcome = 'signed_early' and under_early then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  rules := private.signing_rules(place.id);
  if char_length(said_comment) > 280 then raise exception 'invalid' using errcode = 'P0001'; end if;
  -- The four set answers only where the business asks them; the office's mark under an earlier
  -- signature says "not checked" anywhere.
  if (outcome = 'signed_early' or (outcome = 'not_checked' and not under_early)) and rules ->> 'arrival' <> 'presets' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  -- Everything arrived: a set answer, or every item ticked.
  if outcome = 'all_received' and rules ->> 'arrival' <> 'presets'
    and not ((rules ->> 'checkItems')::boolean and said_check in ('one_by_one', 'select_all')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if outcome = 'exceptions' and not (rules ->> 'checkItems')::boolean then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Signed: with one of the location's reasons, or with none where it has none to pick.
  if outcome = 'signed' then
    if rules ->> 'arrival' = 'presets' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if said_reason is null then
      if rules ->> 'arrival' = 'reasons' and jsonb_array_length(rules -> 'reasons') > 0 then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    elsif rules ->> 'arrival' <> 'reasons' or not exists (select 1 from jsonb_array_elements(rules -> 'reasons') r where r ->> 'name' = said_reason) then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
  elsif said_reason is not null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  -- Short, damaged or refused only where the business shows them; else only "not ticked".
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_delivery -> 'items', '[]'::jsonb)) i
    where ((i ->> 'problem') = 'unticked') = (rules ->> 'problemTypes')::boolean
  ) then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  if outcome = 'signed_on_paper' then
    signature := null;
    signer_name := null;
  elsif under_early then
    if early.id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    signature := early.signature_path;
    signer := early.signer_contact_id;
    signer_user := early.signer_membership_id;
    signer_name := early.signer_name;
  else
    if p_delivery ->> 'signer_contact_id' is not null then
      select c.id, c.name into signer, signer_name from public.location_contacts c
      where c.id = (p_delivery ->> 'signer_contact_id')::uuid and c.location_id = place.id and c.active and c.approved_signer;
      if not found then
        select m.id, m.name into signer_user, signer_name from public.memberships m
        where m.id = (p_delivery ->> 'signer_contact_id')::uuid and m.client_id = place.client_id and m.removed_at is null
          and (m.all_locations or exists (select 1 from public.membership_locations ml where ml.membership_id = m.id and ml.location_id = place.id));
        if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
      end if;
    elsif who.client_id is not null then
      signer_user := who.id;
      signer_name := who.name;
    elsif signer_name is not null then
      select c.id into signer from public.location_contacts c
      where c.location_id = place.id and c.active and not c.approved_signer and lower(trim(c.name)) = lower(signer_name) limit 1;
      if signer is null then
        insert into public.location_contacts (business_id, location_id, name, role, approved_signer, added_at_delivery, email)
        values (place.business_id, place.id, signer_name, 'receives', false, true, signer_email) returning id into signer;
        new_signer := true;
      elsif signer_email is not null then
        update public.location_contacts c set email = signer_email where c.id = signer and c.email is null;
      end if;
    end if;
    -- Only a file the server put in this order's own folder.
    folder := place.business_id || '/' || place.id || '/' || o.id || '/';
    if signature is null or left(signature, length(folder)) <> folder then raise exception 'not_allowed' using errcode = 'P0001'; end if;

    -- Whoever is named as the signer is kept, every time, even signing as themselves on their own
    -- device; whether they are told is the event Signed in your name's (docs/events-plan.md).
    if signer_user is not null then
      signed_for := jsonb_build_object('membership', signer_user)
        || case when signer_user = who.id then jsonb_build_object('self', true) else '{}'::jsonb end;
    elsif signer is not null then
      signed_for := jsonb_build_object('contact', signer);
    end if;
    if who.client_id is null then
      signed_for := coalesce(signed_for, '{}'::jsonb) || jsonb_build_object('others', true, 'name', signer_name);
    end if;
  end if;
  folder := place.business_id || '/' || place.id || '/' || o.id || '/';
  if photo is not null and left(photo, length(folder)) <> folder then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  insert into public.deliveries (
    business_id, location_id, order_id, invoice_id, outcome, check_mode, signer_contact_id, signer_membership_id, signer_name, signature_path, photo_path,
    recorded_by, signed_at, submit_key, by_client, reason, comment
  ) values (
    place.business_id, place.id, o.id, invoice.id, outcome, p_delivery ->> 'check_mode', signer, signer_user, signer_name, signature, photo,
    -- A device's clock may be ahead.
    who.id, least((p_delivery ->> 'signed_at')::timestamptz, now()), p_submit_key, who.client_id is not null, said_reason, said_comment
  ) returning id into made;

  if outcome = 'exceptions' then
    insert into public.delivery_items (delivery_id, invoice_item_id, invoice_id, business_id, location_id, problem, delivered_quantity, reason)
    select made, t.id, invoice.id, place.business_id, place.id, i ->> 'problem', (i ->> 'delivered_quantity')::int, coalesce(i ->> 'reason', '')
    from jsonb_array_elements(p_delivery -> 'items') i
    join public.invoice_items t on t.id = (i ->> 'invoice_item_id')::uuid and t.invoice_id = invoice.id;
    -- Every line named is the invoice's, and what arrived short is less than what was invoiced.
    if jsonb_array_length(p_delivery -> 'items') = 0
      or (select count(*) from public.delivery_items x where x.delivery_id = made) <> jsonb_array_length(p_delivery -> 'items')
      or exists (
        select 1 from public.delivery_items x join public.invoice_items t on t.id = x.invoice_item_id
        where x.delivery_id = made and x.delivered_quantity >= t.quantity
      )
    then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;

  if outcome <> 'signed_early' then
    update public.orders x set status = 'delivered', delivered_at = now() where x.id = o.id;
  end if;

  insert into public.office_alerts (business_id, kind, order_id, details)
  select place.business_id, k.kind, o.id, jsonb_build_object('delivery', made)
    || case when k.kind = 'new_signer' then jsonb_build_object('told', signer_email is not null) else '{}'::jsonb end
  from (values ('new_signer', new_signer), ('not_checked', outcome = 'not_checked'), ('delivery_problems', outcome = 'exceptions'),
    ('needs_look', said_reason is not null and exists (
      select 1 from jsonb_array_elements(rules -> 'reasons') r where r ->> 'name' = said_reason and (r ->> 'needsLook')::boolean))) as k(kind, applies)
  where k.applies;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (place.business_id, who.id, p_via, 'record_delivery', 'order', o.id,
    jsonb_build_object('reference', o.reference, 'outcome', outcome, 'delivery', made)
      || case when signed_for is null then '{}'::jsonb else jsonb_build_object('signed_for', signed_for) end);
  return made;
end;
$function$;

-- The order's history: the customers' steps and who did them from the events; the office's steps
-- its business turned off come tucked.
drop function public.order_history(uuid, text);
create function public.order_history(p_location uuid, p_reference text)
 RETURNS TABLE(at timestamp with time zone, action text, by_name text, by_office boolean, after jsonb, before jsonb, invoice jsonb, money jsonb, tucked boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with place as (
    select l.id, l.business_id, l.client_id
    from public.locations l
    where l.id = p_location
  ), allowed as (
    select
      exists (select 1 from place p where p.business_id in (select private.my_businesses('{admin,driver}'))) as staff,
      exists (select 1 from place p where p.id in (select private.my_locations())) as client
  ), bills as (
    -- The order's invoices, every one it has had.
    select i.id, i.number, i.total_cents
    from public.invoices i
    join public.orders o on o.id = i.order_id
    join place p on p.id = o.location_id and p.business_id = i.business_id
    where o.reference = p_reference
      and ((select staff from allowed) or (select client from allowed))
  ), steps as (
    -- Ids as text: the audit's are numbers, the ledger's uuids; they only break ties of time.
    select a.id::text as id, a.at, a.action, a.membership_id, a.details -> 'after' as after, null::jsonb as invoice, null::jsonb as money
    from public.audit_log a
    join public.orders o on o.id = a.entity_id
    join place p on p.id = o.location_id and p.business_id = a.business_id
    where a.entity = 'order' and o.reference = p_reference
      and ((select staff from allowed) or (select client from allowed))
    union all
    select a.id::text, a.at, a.action, a.membership_id, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('id', a.entity_id, 'number', a.details ->> 'number', 'revision', (a.details ->> 'revision')::int,
        'replaces', a.details ->> 'replaces', 'reason', a.details ->> 'reason')),
      null::jsonb
    from public.audit_log a
    join public.invoices i on i.id = a.entity_id
    join public.orders o on o.id = i.order_id
    join place p on p.id = o.location_id and p.business_id = a.business_id
    where a.entity = 'invoice' and o.reference = p_reference
      and a.action in ('issue_invoice', 'void_invoice', 'open_revision', 'reissue_invoice', 'revise_invoice')
      and ((select staff from allowed) or (select client from allowed))
    union all
    -- A payment put on the invoice, and what the invoice owed once it was.
    select pa.id::text, pa.applied_at, 'payment_applied', pa.applied_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('payment', pa.payment_id, 'invoice', b.number, 'amount_cents', pa.amount_cents,
        'method', pay.method, 'reference', case when (select staff from allowed) then pay.reference end, 'received_on', pay.received_on,
        'owed_after_cents', greatest(0, b.total_cents
          - (select coalesce(sum(m.total_cents), 0) from public.credit_memos m
             where m.invoice_id = b.id and m.status <> 'draft' and m.created_at <= pa.applied_at and (m.voided_at is null or m.voided_at > pa.applied_at))
          - (select coalesce(sum(x.amount_cents), 0) from public.payment_applications x
             where x.invoice_id = b.id and (x.applied_at, x.id) <= (pa.applied_at, pa.id))
          + (select coalesce(sum(r.amount_cents), 0) from public.payment_reversals r join public.payment_applications x on x.id = r.application_id
             where x.invoice_id = b.id and r.reversed_at <= pa.applied_at))))
    from bills b
    join public.payment_applications pa on pa.invoice_id = b.id
    join public.payments pay on pay.id = pa.payment_id
    where (select staff from allowed) or (select client from allowed)
    union all
    -- A payment taken off the invoice: its share of it, and why.
    select r.id::text, r.reversed_at, 'payment_reversed', r.reversed_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('payment', r.payment_id, 'invoice', b.number, 'amount_cents', r.amount_cents,
        'method', pay.method, 'reference', case when (select staff from allowed) then pay.reference end, 'received_on', pay.received_on,
        'kind', r.kind, 'reason', case when (select staff from allowed) then r.reason end))
    from bills b
    join public.payment_applications pa on pa.invoice_id = b.id
    join public.payment_reversals r on r.application_id = pa.id
    join public.payments pay on pay.id = pa.payment_id
    where (select staff from allowed) or (select client from allowed)
    union all
    -- A credit memo issued on the invoice, with its lines.
    select m.id::text, m.created_at, 'credit_memo_issued', m.issued_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('memo', m.id, 'number', m.number, 'invoice', b.number, 'invoice_id', b.id, 'amount_cents', m.total_cents,
        'note', nullif(btrim(m.memo), ''),
        'lines', (select coalesce(jsonb_agg(jsonb_build_object('description', it.description, 'unit', it.unit, 'quantity', c.quantity, 'reason', c.reason,
            'amount_cents', (c.unit_price_cents::bigint * c.quantity + 500) / 1000) order by it.position), '[]'::jsonb)
          from public.credit_memo_items c join public.invoice_items it on it.id = c.invoice_item_id
          where c.credit_memo_id = m.id)))
    from bills b
    join public.credit_memos m on m.invoice_id = b.id and m.status <> 'draft'
    union all
    -- A credit memo voided, and why.
    select m.id::text, m.voided_at, 'credit_memo_voided', m.voided_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('memo', m.id, 'number', m.number, 'invoice', b.number, 'invoice_id', b.id, 'amount_cents', m.total_cents, 'reason', m.void_reason))
    from bills b
    join public.credit_memos m on m.invoice_id = b.id and m.status = 'void' and m.voided_at is not null
  ), framed as (
    select s.*,
      (select e.after from steps e where e.after is not null and (e.at, e.id) < (s.at, s.id) order by e.at desc, e.id desc limit 1) as before
    from steps s
  )
  select f.at, f.action,
    -- The customer sees who of the office did it where the event says so; else the business's name.
    case when m.client_id is not null or (select staff from allowed)
      or private.event_on(p.business_id, p.id, 'customers', private.event_of_step(f.action), 'who') then m.name end,
    coalesce(m.client_id is null, true),
    f.after,
    f.before,
    f.invoice,
    f.money,
    -- The office's: a step its business turned off is tucked away, never gone.
    (select staff from allowed) and not private.event_on(p.business_id, null, 'team', private.event_of_step(f.action), 'page')
  from framed f
  cross join place p
  left join public.memberships m on m.id = f.membership_id
  where (select staff from allowed)
    or (private.customer_sees_step(f.action, f.before, f.after, true)
      and private.event_on(p.business_id, p.id, 'customers', private.event_of_step(f.action), 'page'))
  order by f.at, f.id
$function$;
revoke execute on function public.order_history(uuid, text) from public, anon;
grant execute on function public.order_history(uuid, text) to authenticated, service_role;

-- The notifications the events gained, off until a level turns them on (docs/events-plan.md, stage 3).
create or replace function private.notification_event_ok(event text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'order_canceled_by_office',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed', 'invoice_issued', 'invoice_corrected',
    'driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved',
    'photo_ready', 'photo_failed',
    'order_reminder', 'favorite_ready',
    'signed_for_you',
    'statements_ready', 'statements_sent', 'statement_failed',
    'order_kept', 'invoice_taken_back', 'payment_recorded', 'payment_reversed', 'credit_changed',
    'colleague_ordered', 'colleague_changed', 'colleague_cancel_asked',
    'customer_invoice_taken_back', 'customer_payment', 'customer_payment_taken_off', 'customer_credit'
  )
$$;

-- One payment can reach several orders: each order is told once.
alter table public.notification_events drop constraint notification_events_audit_id_event_key;
alter table public.notification_events add constraint notification_events_audit_id_event_order_key unique (audit_id, event, order_id);

create or replace function private.queue_notification_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_order uuid := case when new.entity = 'order' then new.entity_id end;
  events text[];
begin
  -- Money: each order a payment reached or left, and the order a credit memo is on. The ledger's
  -- rows are written before the step is, in the same transaction, so they carry its time.
  if new.action in ('record_payment', 'apply_payment') then
    insert into public.notification_events (business_id, audit_id, event, order_id, actor_membership_id, details)
    select new.business_id, new.id, e, i.order_id, new.membership_id, jsonb_build_object('action', 'payment_applied')
    from public.payment_applications a
    join public.invoices i on i.id = a.invoice_id
    cross join unnest(array['payment_recorded', 'customer_payment']) as e
    where a.business_id = new.business_id and a.applied_at = now()
      and (new.action = 'apply_payment' or a.payment_id = new.entity_id)
    group by i.order_id, e
    on conflict (audit_id, event, order_id) do nothing;
    return new;
  end if;
  if new.action in ('reverse_payment', 'reverse_application') then
    insert into public.notification_events (business_id, audit_id, event, order_id, actor_membership_id, details)
    select new.business_id, new.id, e, i.order_id, new.membership_id, jsonb_build_object('action', 'payment_reversed')
    from public.payment_reversals r
    join public.payment_applications a on a.id = r.application_id
    join public.invoices i on i.id = a.invoice_id
    cross join unnest(array['payment_reversed', 'customer_payment_taken_off']) as e
    where r.business_id = new.business_id and r.reversed_at = now() and r.payment_id = new.entity_id
    group by i.order_id, e
    on conflict (audit_id, event, order_id) do nothing;
    return new;
  end if;
  if new.entity = 'credit_memo' then
    select i.order_id into the_order from public.credit_memos m join public.invoices i on i.id = m.invoice_id where m.id = new.entity_id;
    if the_order is null then return new; end if;
    insert into public.notification_events (business_id, audit_id, event, order_id, actor_membership_id, details)
    select new.business_id, new.id, e, the_order, new.membership_id,
      jsonb_build_object('action', case when new.action = 'void_credit_memo' then 'credit_memo_voided' else 'credit_memo_issued' end)
    from unnest(array['credit_changed', 'customer_credit']) as e
    on conflict (audit_id, event, order_id) do nothing;
    return new;
  end if;

  if new.entity = 'invoice' then
    select i.order_id into the_order from public.invoices i where i.id = new.entity_id;
  end if;
  if the_order is null then return new; end if;

  events := case new.action
    when 'submit_order' then array['order_new', 'driver_order_new', 'colleague_ordered']
    when 'change_order' then array['order_changed_by_chef', 'driver_order_changed', 'colleague_changed']
    when 'ask_to_cancel' then array['cancel_requested', 'colleague_cancel_asked']
    when 'issue_invoice' then array['order_confirmed', 'invoice_issued']
    when 'reissue_invoice' then array['invoice_corrected', 'invoice_issued']
    when 'revise_invoice' then array['invoice_corrected', 'invoice_issued']
    when 'edit_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'add_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'move_delivery' then array['delivery_moved', 'driver_delivery_moved']
    when 'cancel_order' then array['cancel_answered', 'driver_order_canceled']
    when 'office_cancel' then array['order_canceled_by_office', 'driver_order_canceled']
    when 'keep_order' then array['cancel_answered', 'order_kept']
    when 'undo_confirm' then array['invoice_taken_back', 'customer_invoice_taken_back']
    -- Signed before delivery: nothing was delivered yet.
    when 'record_delivery' then
      case when new.details ->> 'outcome' = 'signed_early' then array['delivery_signed'] else array['order_delivered', 'delivery_signed'] end
      || case when new.details ? 'signed_for' then array['signed_for_you'] else array[]::text[] end
    else array[]::text[]
  end;

  insert into public.notification_events (business_id, audit_id, event, order_id, actor_membership_id, details)
  select new.business_id, new.id, e, the_order, new.membership_id,
    jsonb_build_object('action', new.action)
      || (new.details - 'after' - 'before')
      || jsonb_strip_nulls(jsonb_build_object('was_delivery_date', new.details -> 'before' ->> 'delivery_date'))
  from unnest(events) as e
  on conflict (audit_id, event, order_id) do nothing;
  return new;
end;
$$;
