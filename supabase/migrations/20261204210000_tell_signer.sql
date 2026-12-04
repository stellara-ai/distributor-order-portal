-- Telling the person signed for (owner, 2026-12-04): whoever is named as the signer is told every
-- time, even signing as themselves on their own device, as a guard against signing in someone's
-- name; the notice opens the order, with the invoice and the signature. On for every
-- business by default; the business turns it off in Settings → Notices, and a location may differ
-- (its client's page), as "Everyone at a location is told" does. Each function changes from its
-- live definition, by exact text, once.

alter table public.businesses add column tell_signer boolean not null default true;
alter table public.locations add column tell_signer boolean;
comment on column public.locations.tell_signer is 'Tell the person signed for; null follows the business.';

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

-- The business's switch.
select private.rewrite_function('public', 'save_business_settings',
  $old$'notices.everyoneAtLocation', 'drivers.mayInvoice',$old$,
  $new$'notices.everyoneAtLocation', 'notices.tellSigner', 'drivers.mayInvoice',$new$);
select private.rewrite_function('public', 'save_business_settings',
  $old$    client_notify_everyone = coalesce((p_values ->> 'notices.everyoneAtLocation')::boolean, b.client_notify_everyone),$old$,
  $new$    client_notify_everyone = coalesce((p_values ->> 'notices.everyoneAtLocation')::boolean, b.client_notify_everyone),
    tell_signer = coalesce((p_values ->> 'notices.tellSigner')::boolean, b.tell_signer),$new$);

-- Whoever is named as the signer is told every time, themselves included, where the location, else
-- the business, says so (on by default).
select private.rewrite_function('public', 'record_delivery',
  $old$    -- Signed in someone else's name, by another's hand or on another's device: that person is told.
    if signer_user is not null and signer_user <> who.id then
      signed_for := jsonb_build_object('membership', signer_user);
    elsif signer is not null and not new_signer then
      signed_for := jsonb_build_object('contact', signer);
    end if;$old$,
  $new$    -- Whoever is named as the signer is told, every time, even signing as themselves on their own
    -- device, where the location, else the business, says so.
    if not coalesce(place.tell_signer, (select b.tell_signer from public.businesses b where b.id = place.business_id)) then
      signed_for := null;
    elsif signer_user is not null then
      signed_for := jsonb_build_object('membership', signer_user)
        || case when signer_user = who.id then jsonb_build_object('self', true) else '{}'::jsonb end;
    elsif signer is not null and not new_signer then
      signed_for := jsonb_build_object('contact', signer);
    end if;$new$);

drop function private.rewrite_function(text, text, text, text);

-- The location's own answer: a new argument, so the function is made again with it.
drop function public.save_location_settings(uuid, text, uuid, uuid, boolean, jsonb, boolean);
create function public.save_location_settings(
  p_user uuid, p_via text, p_business uuid, p_location uuid, p_sees_changes boolean, p_allowances jsonb,
  p_everyone boolean default null, p_tell_signer boolean default null
)
 returns void
 language plpgsql
 set search_path to ''
as $function$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
  answer record;
begin
  update public.locations l set client_sees_changes = p_sees_changes, client_notify_everyone = p_everyone, tell_signer = p_tell_signer
  where l.id = p_location and l.business_id = p_business;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_allowances) <> 'object' then raise exception 'invalid' using errcode = 'P0001'; end if;
  for answer in select key, value from jsonb_each(p_allowances) loop
    if answer.key not in ('order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'invoice_corrected') then
      raise exception 'invalid' using errcode = 'P0001';
    end if;
    if jsonb_typeof(answer.value) = 'null' then
      delete from public.notification_allowances a where a.business_id = p_business and a.location_id = p_location and a.event = answer.key;
    else
      insert into public.notification_allowances (business_id, location_id, event, allowed)
      values (p_business, p_location, answer.key, (answer.value)::text::boolean)
      on conflict (business_id, location_id, event) do update set allowed = excluded.allowed;
    end if;
  end loop;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_location_settings', 'location', p_location,
    jsonb_build_object('sees_changes', p_sees_changes, 'everyone', p_everyone, 'tell_signer', p_tell_signer, 'allowances', p_allowances));
end;
$function$;
revoke all on function public.save_location_settings(uuid, text, uuid, uuid, boolean, jsonb, boolean, boolean) from public, anon, authenticated;
grant execute on function public.save_location_settings(uuid, text, uuid, uuid, boolean, jsonb, boolean, boolean) to service_role;
