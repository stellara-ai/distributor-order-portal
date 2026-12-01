-- Who at a location is told of its orders (decided 2026-12-01): only the person who placed the
-- order, as until now, or everyone who may open that location. The business sets the default
-- (only the person who placed it); a location may answer for itself, set on the client's page by
-- whoever keeps clients. A location's null is the business's answer. The sender reads both.

alter table public.businesses add column client_notify_everyone boolean not null default false;
alter table public.locations add column client_notify_everyone boolean;

-- Rewrites one line of a function as it is in the database; stops if the line is not there exactly
-- once. Made here and dropped at the end, as in the earlier migrations that used it.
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

-- The business's default, saved with its other settings.
select private.rewrite_function('save_business_settings',
  '''history.clientSeesChanges'', ''drivers.mayInvoice''',
  '''history.clientSeesChanges'', ''notices.everyoneAtLocation'', ''drivers.mayInvoice''');
select private.rewrite_function('save_business_settings',
  '    client_sees_changes = coalesce((p_values ->> ''history.clientSeesChanges'')::boolean, b.client_sees_changes),',
  '    client_sees_changes = coalesce((p_values ->> ''history.clientSeesChanges'')::boolean, b.client_sees_changes),
    client_notify_everyone = coalesce((p_values ->> ''notices.everyoneAtLocation'')::boolean, b.client_notify_everyone),');

drop function private.rewrite_function(text, text, text);

-- A location's own answers, now with who is told; null: as the business says.
drop function public.save_location_settings(uuid, text, uuid, uuid, boolean, jsonb);
create function public.save_location_settings(p_user uuid, p_via text, p_business uuid, p_location uuid, p_sees_changes boolean, p_allowances jsonb, p_everyone boolean default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
  answer record;
begin
  update public.locations l set client_sees_changes = p_sees_changes, client_notify_everyone = p_everyone
  where l.id = p_location and l.business_id = p_business;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_allowances) <> 'object' then raise exception 'invalid' using errcode = 'P0001'; end if;
  for answer in select key, value from jsonb_each(p_allowances) loop
    if answer.key not in ('order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered') then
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
    jsonb_build_object('sees_changes', p_sees_changes, 'everyone', p_everyone, 'allowances', p_allowances));
end;
$$;
revoke execute on function public.save_location_settings(uuid, text, uuid, uuid, boolean, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.save_location_settings(uuid, text, uuid, uuid, boolean, jsonb, boolean) to service_role;
