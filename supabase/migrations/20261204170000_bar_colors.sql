-- Bar colors (owner, 2026-12-04): a business's bars keep the page's own color until it colors them,
-- with its main color or a color of its own (brand.barStyle: neutral, main or custom; brand.barColor),
-- and the bottom toolbar on a phone is neutral unless it is to match the top bar (brand.bottomBar:
-- same or neutral). All kept in branding, which every screen already reads. brand.bar stays the
-- secondary color, for the chosen tab and links.
--
-- A business whose bar was colored before keeps it: its secondary color becomes its custom bar color,
-- both bars, so its screens do not change until it chooses. The settings save function learns the
-- three new names; nothing else in it changes.

update public.businesses
set branding = branding || jsonb_build_object('barStyle', 'custom', 'barColor', branding -> 'bar', 'bottomBar', 'same')
where branding ? 'bar' and not branding ? 'barStyle';

create or replace function public.save_business_settings(p_user uuid, p_via text, p_business uuid, p_values jsonb, p_before jsonb, p_onboarded boolean default false)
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
    'brand.primary', 'brand.bar', 'brand.logo', 'brand.wordmark', 'brand.icon', 'brand.appName',
    'brand.logoDark', 'brand.wordmarkDark', 'brand.background', 'brand.productPhotos',
    'brand.barStyle', 'brand.barColor', 'brand.bottomBar',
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
    -- A setting saved as null is cleared, so the app's default applies again.
    branding = jsonb_strip_nulls(b.branding
      || case when p_values ? 'brand.primary' then jsonb_build_object('primary', p_values -> 'brand.primary') else '{}' end
      || case when p_values ? 'brand.bar' then jsonb_build_object('bar', p_values -> 'brand.bar') else '{}' end
      || case when p_values ? 'brand.logo' then jsonb_build_object('logoPath', p_values -> 'brand.logo') else '{}' end
      || case when p_values ? 'brand.wordmark' then jsonb_build_object('wordmarkPath', p_values -> 'brand.wordmark') else '{}' end
      || case when p_values ? 'brand.icon' then jsonb_build_object('iconPath', p_values -> 'brand.icon') else '{}' end
      || case when p_values ? 'brand.appName' then jsonb_build_object('appName', p_values -> 'brand.appName') else '{}' end
      || case when p_values ? 'brand.logoDark' then jsonb_build_object('logoDarkPath', p_values -> 'brand.logoDark') else '{}' end
      || case when p_values ? 'brand.wordmarkDark' then jsonb_build_object('wordmarkDarkPath', p_values -> 'brand.wordmarkDark') else '{}' end
      || case when p_values ? 'brand.background' then jsonb_build_object('background', p_values -> 'brand.background') else '{}' end
      || case when p_values ? 'brand.productPhotos' then jsonb_build_object('productPhotos', p_values -> 'brand.productPhotos') else '{}' end
      || case when p_values ? 'brand.barStyle' then jsonb_build_object('barStyle', p_values -> 'brand.barStyle') else '{}' end
      || case when p_values ? 'brand.barColor' then jsonb_build_object('barColor', p_values -> 'brand.barColor') else '{}' end
      || case when p_values ? 'brand.bottomBar' then jsonb_build_object('bottomBar', p_values -> 'brand.bottomBar') else '{}' end),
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
