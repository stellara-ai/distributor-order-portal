-- Invoicing by permission: the office always may; a driver may when the business allows it, so
-- an order can be invoiced at the door and signed there. On by default. Later the Users screen
-- sets it person by person.

alter table public.business_settings add column drivers_may_invoice boolean not null default true;

-- The business's people who may press Invoice: the office, and its drivers when allowed.
create function private.invoicing_member(p_user uuid, p_business uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  found_id uuid;
begin
  select m.id into found_id
  from public.memberships m
  join public.business_settings s on s.business_id = m.business_id
  where m.user_id = p_user and m.business_id = p_business and m.removed_at is null
    and (m.role = 'admin' or (m.role = 'driver' and s.drivers_may_invoice))
  for share of m;
  if found_id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  return found_id;
end;
$$;

-- As before, but open to whoever may invoice.
create or replace function public.confirm_order(p_user uuid, p_via text, p_business uuid, p_reference text, p_seen_revision int)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.invoicing_member(p_user, p_business);
  seen public.orders;
  wait smallint;
  asked uuid;
begin
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if seen.status = 'confirmed' then return seen.reference; end if;
  if seen.status <> 'sent' then raise exception 'closed' using errcode = 'P0001'; end if;
  if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
  if seen.cancel_request is not null and seen.cancel_request ->> 'keptAt' is null then
    raise exception 'not_invoiceable' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.order_items i where i.order_id = seen.id and i.quantity > 0 and i.unit_price_cents > 0) then
    raise exception 'not_invoiceable' using errcode = 'P0001';
  end if;
  select s.invoice_wait_minutes into wait from public.business_settings s where s.business_id = p_business;
  update public.orders o set status = 'confirmed', confirmed_at = now(), undo_until = now() + make_interval(mins => coalesce(wait, 2))
  where o.id = seen.id;
  insert into public.order_confirmations (business_id, order_id, confirmed_by) values (p_business, seen.id, who)
  returning id into asked;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'confirm_order', 'order', seen.id, jsonb_build_object('reference', seen.reference));

  -- No wait: the number now, when every line has a price; the PDF and the print follow within seconds.
  -- A line without a price, or numbering not yet set, leaves it to the clock, as with a wait.
  if wait = 0 then
    begin
      if public.issue_invoice(asked) is not null then perform private.wake_invoice_worker(); end if;
    exception when sqlstate 'P0001' then
      if sqlerrm <> 'numbering_not_set' then raise; end if;
    end;
  end if;
  return seen.reference;
end;
$$;

-- Whether the signed-in person may press Invoice, for the screens to show it or not: drivers do
-- not read the business's settings themselves.
create function public.may_invoice(p_business uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    join public.business_settings s on s.business_id = m.business_id
    where m.user_id = (select auth.uid()) and m.business_id = p_business and m.removed_at is null
      and (m.role = 'admin' or (m.role = 'driver' and s.drivers_may_invoice))
  )
$$;

revoke execute on function private.invoicing_member(uuid, uuid), public.may_invoice(uuid) from public, anon, authenticated;
grant execute on function private.invoicing_member(uuid, uuid) to service_role;
grant execute on function public.may_invoice(uuid) to authenticated;
