-- A client's and its locations' own settings (decided 2026-11-30), changed on the client's page
-- by whoever keeps clients: whether the client's people sign on their own device
-- (clients.client_signing), and per location whether its people see the office's changes
-- (locations.client_sees_changes) and which customer notifications they may get
-- (notification_allowances). A null is the business's setting; the columns and the table exist
-- since 1.7 and are already read by signing and notifications, so nothing else changes.

-- Whether the client's people sign on their own device; null: as the business says.
create function public.save_client_settings(p_user uuid, p_via text, p_business uuid, p_client uuid, p_client_signs boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
begin
  update public.clients c set client_signing = p_client_signs where c.id = p_client and c.business_id = p_business;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'save_client_settings', 'client', p_client, jsonb_build_object('client_signs', p_client_signs));
end;
$$;

-- A location's own answers: whether its people see the office's changes, and for each customer
-- notification whether they may get it ({event: true | false | null}); null: as the business says.
create function public.save_location_settings(p_user uuid, p_via text, p_business uuid, p_location uuid, p_sees_changes boolean, p_allowances jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'clients.manage');
  answer record;
begin
  update public.locations l set client_sees_changes = p_sees_changes where l.id = p_location and l.business_id = p_business;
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
  values (p_business, who, p_via, 'save_location_settings', 'location', p_location, jsonb_build_object('sees_changes', p_sees_changes, 'allowances', p_allowances));
end;
$$;

revoke execute on function
  public.save_client_settings(uuid, text, uuid, uuid, boolean),
  public.save_location_settings(uuid, text, uuid, uuid, boolean, jsonb)
from public, anon, authenticated;
grant execute on function
  public.save_client_settings(uuid, text, uuid, uuid, boolean),
  public.save_location_settings(uuid, text, uuid, uuid, boolean, jsonb)
to service_role;
