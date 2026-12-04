-- Saving a business's settings works again. `20261204170000_bar_colors` recreated
-- `save_business_settings` from the copy in `20261130160000_product_photos_setting`, which predates
-- every later in-place change to it, so every save failed (it asked `private.settings_editor`, which
-- `20261201090000_roles_drop_column` removed) and four settings were no longer accepted or saved.
--
-- The later changes are made again here, in their order and with their own words, on the function
-- as it is now (which keeps the three bar settings): the one permission check
-- (`20261130180000_roles_checks`), the business's checked address (`20261201160000_addresses`), the
-- notice to everyone at a location (`20261201170000_notify_everyone`), the channel switches
-- (`20261202140000_channel_switches`) and their audiences moving to each person
-- (`20261202150000_person_channels`). Each stops the migration if its text is not there exactly once.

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
    raise exception 'Function % does not hold the expected text exactly once: %', p_name, p_old;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

-- 20261130180000_roles_checks
select private.rewrite_function('save_business_settings',
  'private.settings_editor(p_user, p_business)',
  'private.require(p_user, p_business, ''settings.manage'')');

-- 20261201160000_addresses
select private.rewrite_function('save_business_settings',
  '''business.name'', ''business.address'',',
  '''business.name'', ''business.address'', ''business.addressPlace'',');
select private.rewrite_function('save_business_settings',
  '    phone = coalesce(p_values ->> ''business.phone'', b.phone),',
  '    address_place = case when p_values ? ''business.addressPlace'' then nullif(p_values -> ''business.addressPlace'', ''null''::jsonb) else b.address_place end,
    phone = coalesce(p_values ->> ''business.phone'', b.phone),');

-- 20261201170000_notify_everyone
select private.rewrite_function('save_business_settings',
  '''history.clientSeesChanges'', ''drivers.mayInvoice''',
  '''history.clientSeesChanges'', ''notices.everyoneAtLocation'', ''drivers.mayInvoice''');
select private.rewrite_function('save_business_settings',
  '    client_sees_changes = coalesce((p_values ->> ''history.clientSeesChanges'')::boolean, b.client_sees_changes),',
  '    client_sees_changes = coalesce((p_values ->> ''history.clientSeesChanges'')::boolean, b.client_sees_changes),
    client_notify_everyone = coalesce((p_values ->> ''notices.everyoneAtLocation'')::boolean, b.client_notify_everyone),');

-- 20261202140000_channel_switches
select private.rewrite_function('save_business_settings',
  '''notices.everyoneAtLocation'', ''drivers.mayInvoice''',
  '''notices.everyoneAtLocation'', ''drivers.mayInvoice'',
    ''channels.email'', ''channels.email.audiences'', ''channels.push'', ''channels.push.audiences'',
    ''channels.sms'', ''channels.sms.audiences'', ''channels.whatsapp'', ''channels.whatsapp.audiences''');
select private.rewrite_function('save_business_settings',
  '    drivers_may_invoice = coalesce((p_values ->> ''drivers.mayInvoice'')::boolean, s.drivers_may_invoice)',
  '    drivers_may_invoice = coalesce((p_values ->> ''drivers.mayInvoice'')::boolean, s.drivers_may_invoice),
    notification_options = s.notification_options || jsonb_build_object(''channels'',
      coalesce(s.notification_options -> ''channels'', ''{}'')
      || coalesce((select jsonb_object_agg(substr(c.key, 10), c.value) from jsonb_each(p_values) c where c.key like ''channels.%''), ''{}''))');

-- 20261202150000_person_channels
select private.rewrite_function('save_business_settings', ', ''channels.email.audiences''', '');
select private.rewrite_function('save_business_settings', ', ''channels.push.audiences''', '');
select private.rewrite_function('save_business_settings', ', ''channels.sms.audiences''', '');
select private.rewrite_function('save_business_settings', ', ''channels.whatsapp.audiences''', '');

drop function private.rewrite_function(text, text, text);
