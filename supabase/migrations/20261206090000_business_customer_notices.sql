-- What customers see, set for the whole business (owner, 2026-12-06): which customer notifications a
-- location's people may get, until a location answers for itself. Kept as the allowances with no
-- location, which the app already reads as the business's. The settings save function learns
-- notices.allowances; nothing else in it changes. Changed from its live definition, by exact text, once.
-- Also: "invoice corrected" may be answered at all; the allowances' event check never named it.

alter table public.notification_allowances drop constraint notification_allowances_event_check;
alter table public.notification_allowances add constraint notification_allowances_event_check
  check (event = any (array['order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'invoice_corrected']));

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

select private.rewrite_function('public', 'save_business_settings',
  $old$'notices.tellSigner', 'drivers.mayInvoice',$old$,
  $new$'notices.tellSigner', 'notices.allowances', 'drivers.mayInvoice',$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'change_settings', 'business', p_business, jsonb_build_object('before', p_before, 'after', p_values));$old$,
  $new$  -- The business's answer for each customer notification: the allowance with no location.
  if p_values ? 'notices.allowances' then
    if jsonb_typeof(p_values -> 'notices.allowances') <> 'object' then raise exception 'invalid' using errcode = 'P0001'; end if;
    insert into public.notification_allowances (business_id, location_id, event, allowed)
    select p_business, null, a.key, (a.value)::text::boolean
    from jsonb_each(p_values -> 'notices.allowances') a
    on conflict (business_id, location_id, event) do update set allowed = excluded.allowed;
  end if;

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'change_settings', 'business', p_business, jsonb_build_object('before', p_before, 'after', p_values));$new$);

drop function private.rewrite_function(text, text, text, text);
