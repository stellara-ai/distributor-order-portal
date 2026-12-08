-- Notifications and events replaced the old notice settings (docs/events-plan.md, stage 6). Shipped
-- on 2026-12-07 and 2026-12-08; nothing in the app reads or writes these any more. Removed here:
-- the per-location allowances, the per-person choices, What customers see's "sees changes", Tell the
-- signer, each person's channel list, and the two save functions only they used.
--
-- save_business_settings keeps its body; only the lines named here go, rewritten from the function as
-- it is in the database, and the migration stops if any is not where expected.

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

select private.rewrite_function(
  'save_business_settings',
  $old$ 'history.clientSeesChanges', 'notices.everyoneAtLocation', 'notices.tellSigner', 'notices.allowances', 'drivers.mayInvoice',$old$,
  $new$ 'notices.everyoneAtLocation', 'drivers.mayInvoice',$new$
);

select private.rewrite_function(
  'save_business_settings',
  $old$    client_sees_changes = coalesce((p_values ->> 'history.clientSeesChanges')::boolean, b.client_sees_changes),
$old$,
  ''
);

select private.rewrite_function(
  'save_business_settings',
  $old$    tell_signer = coalesce((p_values ->> 'notices.tellSigner')::boolean, b.tell_signer),
$old$,
  ''
);

select private.rewrite_function(
  'save_business_settings',
  $old$  -- The business's answer for each customer notification: the allowance with no location.
  if p_values ? 'notices.allowances' then
    if jsonb_typeof(p_values -> 'notices.allowances') <> 'object' then raise exception 'invalid' using errcode = 'P0001'; end if;
    insert into public.notification_allowances (business_id, location_id, event, allowed)
    select p_business, null, a.key, (a.value)::text::boolean
    from jsonb_each(p_values -> 'notices.allowances') a
    on conflict (business_id, location_id, event) do update set allowed = excluded.allowed;
  end if;

$old$,
  ''
);

drop function private.rewrite_function(text, text, text);

drop function public.save_location_settings;
drop function public.set_notification_choice;

drop table public.notification_allowances;
drop table public.notification_preferences;

alter table public.businesses drop column client_sees_changes, drop column tell_signer;
alter table public.locations drop column client_sees_changes, drop column tell_signer;
alter table public.memberships drop column channels;
