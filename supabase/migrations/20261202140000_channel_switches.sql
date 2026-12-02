-- Channel switches per business (plan "Texts and WhatsApp per business", step 2, 2026-12-02): the
-- business turns email, push, texts and WhatsApp on or off, and says who may receive each (the
-- office, customers, drivers), because the business pays for texts and WhatsApp. In-app is always
-- on. Kept in business_settings.notification_options under "channels", one entry per setting
-- ("email": true, "email.audiences": ["admin", "client", "driver"]); an absent entry is the app's
-- default (core/settings.ts). People's own choices are kept while a channel is off.
--
-- The settings save function learns the eight new names and merges them in; nothing else changes.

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

drop function private.rewrite_function(text, text, text);
