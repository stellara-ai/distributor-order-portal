-- Settings and onboarding (docs/settings-plan.md): who may change a business's settings, one
-- function that saves them, printers and the office's people kept the same way, a place for the
-- business's logo, wordmark and app icon, and when setup was first complete.
--
-- The rules about what each setting may hold live in core/settings.ts, checked by the server
-- before it calls these; these functions check again who is asking, write in one step, and keep
-- an audit record of every change.

alter table public.businesses add column onboarded_at timestamptz;

-- ---------------------------------------------------------------------------
-- Who may change settings: the business's office, or Stellara setting it up
-- ---------------------------------------------------------------------------

-- Gives the person's office membership, null for a Stellara staff member without one; refuses anyone else.
create function private.settings_editor(p_user uuid, p_business uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  found_id uuid;
begin
  select m.id into found_id from public.memberships m
  where m.user_id = p_user and m.business_id = p_business and m.role = 'admin' and m.removed_at is null
  for share;
  if found_id is not null then return found_id; end if;
  if exists (select 1 from public.platform_owners o where o.user_id = p_user) then return null; end if;
  raise exception 'not_allowed' using errcode = 'P0001';
end;
$$;

-- ---------------------------------------------------------------------------
-- Business settings: one function, every setting set at the business level
-- ---------------------------------------------------------------------------

-- `p_values` holds the settings to change by their names in core/settings.ts; `p_before` what
-- they were, read by the server, for the audit record. A name it does not know is refused, so
-- nothing reaches a column by accident. `p_onboarded` marks setup complete, once.
create function public.save_business_settings(p_user uuid, p_via text, p_business uuid, p_values jsonb, p_before jsonb, p_onboarded boolean default false)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  setting text;
  wanted bigint;
  allowed text[] := array[
    'business.name', 'business.address', 'business.phone', 'business.email', 'business.timeZone', 'business.documentLanguage',
    'brand.primary', 'brand.bar', 'brand.logo', 'brand.wordmark', 'brand.icon',
    'invoices.numbering', 'invoices.firstNumber', 'invoices.waitMinutes', 'invoices.pacaNotice', 'invoices.correctionMethod',
    'deliveries.weekdays', 'deliveries.times', 'deliveries.cutoff',
    'printers.automatic', 'signing.clientSigns', 'history.clientSeesChanges', 'drivers.mayInvoice'
  ];
begin
  for setting in select jsonb_object_keys(p_values) loop
    if not setting = any (allowed) then raise exception 'invalid' using errcode = 'P0001'; end if;
  end loop;

  -- A first invoice number never goes back over one already used.
  if p_values ? 'invoices.firstNumber' then
    wanted := (p_values ->> 'invoices.firstNumber')::bigint;
    if exists (
      select 1 from public.invoices i
      where i.business_id = p_business and i.number ~ '^[0-9]+$' and i.number::bigint >= wanted
    ) then raise exception 'number_used' using errcode = 'P0001'; end if;
  end if;

  update public.businesses b set
    name = coalesce(p_values ->> 'business.name', b.name),
    address = coalesce((select array_agg(value) from jsonb_array_elements_text(p_values -> 'business.address')), b.address),
    phone = coalesce(p_values ->> 'business.phone', b.phone),
    email = coalesce(p_values ->> 'business.email', b.email),
    time_zone = coalesce(p_values ->> 'business.timeZone', b.time_zone),
    default_document_language = coalesce(p_values ->> 'business.documentLanguage', b.default_document_language),
    branding = b.branding
      || case when p_values ? 'brand.primary' then jsonb_build_object('primary', p_values -> 'brand.primary') else '{}' end
      || case when p_values ? 'brand.bar' then jsonb_build_object('bar', p_values -> 'brand.bar') else '{}' end
      || case when p_values ? 'brand.logo' then jsonb_build_object('logoPath', p_values -> 'brand.logo') else '{}' end
      || case when p_values ? 'brand.wordmark' then jsonb_build_object('wordmarkPath', p_values -> 'brand.wordmark') else '{}' end
      || case when p_values ? 'brand.icon' then jsonb_build_object('iconPath', p_values -> 'brand.icon') else '{}' end,
    delivery_weekdays = coalesce((select array_agg(value::smallint) from jsonb_array_elements_text(p_values -> 'deliveries.weekdays')), b.delivery_weekdays),
    delivery_times = coalesce(p_values -> 'deliveries.times', b.delivery_times),
    order_cutoff = case when p_values ? 'deliveries.cutoff' then (p_values ->> 'deliveries.cutoff')::time else b.order_cutoff end,
    client_signing = coalesce((p_values ->> 'signing.clientSigns')::boolean, b.client_signing),
    client_sees_changes = coalesce((p_values ->> 'history.clientSeesChanges')::boolean, b.client_sees_changes),
    onboarded_at = case when p_onboarded then coalesce(b.onboarded_at, now()) else b.onboarded_at end
  where b.id = p_business;

  update public.business_settings s set
    numbering = coalesce(p_values ->> 'invoices.numbering', s.numbering),
    next_invoice_number = coalesce((p_values ->> 'invoices.firstNumber')::bigint, s.next_invoice_number),
    invoice_wait_minutes = coalesce((p_values ->> 'invoices.waitMinutes')::smallint, s.invoice_wait_minutes),
    invoice_options = case when p_values ? 'invoices.pacaNotice' then s.invoice_options || jsonb_build_object('pacaNotice', p_values -> 'invoices.pacaNotice') else s.invoice_options end,
    correction_method = coalesce(p_values ->> 'invoices.correctionMethod', s.correction_method),
    print_automatically = coalesce((p_values ->> 'printers.automatic')::boolean, s.print_automatically),
    drivers_may_invoice = coalesce((p_values ->> 'drivers.mayInvoice')::boolean, s.drivers_may_invoice)
  where s.business_id = p_business;

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'change_settings', 'business', p_business, jsonb_build_object('before', p_before, 'after', p_values));
end;
$$;

-- ---------------------------------------------------------------------------
-- Printers
-- ---------------------------------------------------------------------------

-- Adds a printer, or changes one; making it the default takes that from any other. Gives its id.
create function public.save_printer(p_user uuid, p_via text, p_business uuid, p_printer uuid, p_name text, p_email text, p_default boolean)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  kept uuid;
begin
  if p_default then
    update public.printers p set is_default = false where p.business_id = p_business and p.is_default and p.id is distinct from p_printer;
  end if;
  if p_printer is null then
    insert into public.printers (business_id, name, email, is_default) values (p_business, p_name, p_email, p_default) returning id into kept;
  else
    update public.printers p set name = p_name, email = p_email, is_default = p_default
    where p.id = p_printer and p.business_id = p_business and p.active
    returning p.id into kept;
    if kept is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_printer', 'printer', kept, jsonb_build_object('name', p_name, 'default', p_default));
  return kept;
end;
$$;

-- Takes a printer out of use; its past print jobs keep pointing at it.
create function public.remove_printer(p_user uuid, p_via text, p_business uuid, p_printer uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
begin
  update public.printers p set active = false, is_default = false where p.id = p_printer and p.business_id = p_business;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'remove_printer', 'printer', p_printer, '{}');
end;
$$;

-- ---------------------------------------------------------------------------
-- The office's people and drivers
-- ---------------------------------------------------------------------------

-- Adds someone already given a sign-in by the server (`p_member_user`), as office or driver. Once:
-- someone already in the business in that role is given back.
create function public.add_member(p_user uuid, p_via text, p_business uuid, p_member_user uuid, p_role text, p_name text, p_email text, p_phone text, p_language text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  made uuid;
begin
  if p_role not in ('admin', 'driver') then raise exception 'invalid' using errcode = 'P0001'; end if;
  select m.id into made from public.memberships m
  where m.business_id = p_business and m.user_id = p_member_user and m.role = p_role and m.removed_at is null;
  if made is not null then return made; end if;
  insert into public.memberships (business_id, user_id, role, name, email, phone, language)
  values (p_business, p_member_user, p_role, p_name, lower(p_email), nullif(p_phone, ''), p_language)
  returning id into made;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'add_member', 'membership', made, jsonb_build_object('role', p_role, 'name', p_name));
  return made;
end;
$$;

-- Changes someone's name, phone or role, or takes them out. Never the last person in the office.
create function public.change_member(p_user uuid, p_via text, p_business uuid, p_member uuid, p_role text, p_name text, p_phone text, p_remove boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.settings_editor(p_user, p_business);
  seen public.memberships;
begin
  select * into seen from public.memberships m where m.id = p_member and m.business_id = p_business and m.role in ('admin', 'driver') and m.removed_at is null for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if p_role not in ('admin', 'driver') then raise exception 'invalid' using errcode = 'P0001'; end if;
  if seen.role = 'admin' and (p_remove or p_role <> 'admin')
    and not exists (select 1 from public.memberships m where m.business_id = p_business and m.role = 'admin' and m.removed_at is null and m.id <> p_member)
  then raise exception 'last_office_member' using errcode = 'P0001'; end if;
  update public.memberships m set
    role = p_role, name = p_name, phone = nullif(p_phone, ''),
    removed_at = case when p_remove then now() else null end
  where m.id = p_member;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, case when p_remove then 'remove_member' else 'change_member' end, 'membership', p_member,
    jsonb_build_object('role', p_role, 'name', p_name));
end;
$$;

-- ---------------------------------------------------------------------------
-- The business's logo, wordmark and app icon: shown before anyone signs in, so public
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', true, 1048576, array['image/png', 'image/jpeg', 'image/webp']);
-- Read by anyone through the public address; written only by the server, under the business's id.

revoke execute on function
  private.settings_editor(uuid, uuid),
  public.save_business_settings(uuid, text, uuid, jsonb, jsonb, boolean),
  public.save_printer(uuid, text, uuid, uuid, text, text, boolean),
  public.remove_printer(uuid, text, uuid, uuid),
  public.add_member(uuid, text, uuid, uuid, text, text, text, text, text),
  public.change_member(uuid, text, uuid, uuid, text, text, text, boolean)
from public, anon, authenticated;
grant execute on function
  private.settings_editor(uuid, uuid),
  public.save_business_settings(uuid, text, uuid, jsonb, jsonb, boolean),
  public.save_printer(uuid, text, uuid, uuid, text, text, boolean),
  public.remove_printer(uuid, text, uuid, uuid),
  public.add_member(uuid, text, uuid, uuid, text, text, text, text, text),
  public.change_member(uuid, text, uuid, uuid, text, text, text, boolean)
to service_role;
