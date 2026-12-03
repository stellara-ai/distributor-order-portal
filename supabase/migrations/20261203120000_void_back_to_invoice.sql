-- A corrected invoice sends its order back to be invoiced (owner, 2026-12-03). Voiding an invoice no
-- longer opens a mode of its own with a "Reissue" step: the order returns to where it was before it was
-- invoiced ("To invoice"), with a tag that its invoice was voided at some point (kept for good, no
-- number), and is invoiced again as any order is, through Invoice and its time to undo. The invoice
-- that issues then replaces the voided one, or, when the business revises, becomes the next revision
-- of the same number. A delivered order stays delivered (nothing goes back on the truck); the office
-- invoices it again all the same.
--
-- `orders.correcting` now marks an order sent back to be invoiced, until its invoice issues: what to
-- replace or revise, and why. `public.reissue_invoice` goes.

alter table public.orders add column invoice_voided boolean not null default false;
update public.orders o set invoice_voided = true
where exists (select 1 from public.invoices i where i.order_id = o.id and i.status = 'void');

-- Orders being corrected the earlier way go back to be invoiced now.
update public.orders o set
  status = case when o.status = 'delivered' then 'delivered' else 'sent' end,
  confirmed_at = null,
  undo_until = null
where o.correcting is not null;

drop function public.reissue_invoice(uuid, text, uuid, text, int);

-- Correct invoice: voided now (or kept to be revised), and the order back to be invoiced.
create or replace function public.correct_invoice(
  p_user uuid, p_via text, p_business uuid, p_reference text, p_seen_revision int, p_reason text, p_method text default null
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'orders.invoice');
  seen public.orders;
  inv public.invoices;
  method text;
  why text := btrim(coalesce(p_reason, ''));
begin
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Asked twice (a retry): already back to be invoiced.
  if seen.correcting is not null then return seen.reference; end if;
  if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
  select * into inv from public.invoices i where i.order_id = seen.id and i.status = 'issued' for update;
  if not found then raise exception 'not_issued' using errcode = 'P0001'; end if;
  if char_length(why) not between 1 and 500 then raise exception 'invalid' using errcode = 'P0001'; end if;

  select s.correction_method into method from public.business_settings s where s.business_id = p_business;
  if method is null or method = 'ask' then
    if p_method is null or p_method not in ('void_and_replace', 'revise') then raise exception 'invalid' using errcode = 'P0001'; end if;
    method := p_method;
  end if;

  if method = 'void_and_replace' then
    update public.invoices i set status = 'void', void_reason = why, voided_at = now(), voided_by = who where i.id = inv.id;
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (p_business, who, p_via, 'void_invoice', 'invoice', inv.id,
      jsonb_build_object('number', inv.number, 'reference', seen.reference, 'reason', why));
  else
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (p_business, who, p_via, 'open_revision', 'invoice', inv.id,
      jsonb_build_object('number', inv.number, 'revision', inv.revision, 'reference', seen.reference, 'reason', why));
  end if;

  update public.orders o set
    status = case when seen.status = 'delivered' then 'delivered' else 'sent' end,
    confirmed_at = null,
    undo_until = null,
    invoice_voided = o.invoice_voided or method = 'void_and_replace',
    correcting = jsonb_build_object('invoice_id', inv.id, 'number', inv.number, 'method', method, 'reason', why, 'by', who, 'at', now()),
    revision = seen.revision + 1
  where o.id = seen.id;
  return seen.reference;
end;
$$;
revoke execute on function public.correct_invoice(uuid, text, uuid, text, int, text, text) from public, anon, authenticated;

-- Invoice: a new order, or one sent back to be invoiced (a delivered one stays delivered).
create or replace function public.confirm_order(p_user uuid, p_via text, p_business uuid, p_reference text, p_seen_revision integer)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'orders.invoice');
  seen public.orders;
  wait smallint;
  asked uuid;
begin
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if seen.status = 'confirmed' or (seen.status = 'delivered' and seen.confirmed_at is not null and seen.correcting is not null) then return seen.reference; end if;
  if not (seen.status = 'sent' or (seen.status = 'delivered' and seen.correcting is not null)) then raise exception 'closed' using errcode = 'P0001'; end if;
  if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
  if seen.cancel_request is not null and seen.cancel_request ->> 'keptAt' is null then
    raise exception 'not_invoiceable' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.order_items i where i.order_id = seen.id and i.quantity > 0 and i.unit_price_cents > 0) then
    raise exception 'not_invoiceable' using errcode = 'P0001';
  end if;
  select s.invoice_wait_minutes into wait from public.business_settings s where s.business_id = p_business;
  update public.orders o set
    status = case when seen.status = 'delivered' then 'delivered' else 'confirmed' end,
    confirmed_at = now(),
    undo_until = now() + make_interval(mins => coalesce(wait, 2))
  where o.id = seen.id;
  insert into public.order_confirmations (business_id, order_id, confirmed_by) values (p_business, seen.id, who)
  returning id into asked;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'confirm_order', 'order', seen.id, jsonb_build_object('reference', seen.reference));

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

-- Undo, within the time to undo: back to be invoiced, a delivered order still delivered.
create or replace function public.undo_confirm(p_user uuid, p_via text, p_business uuid, p_reference text, p_confirmed_at timestamptz default null)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'orders.edit');
  seen public.orders;
begin
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if seen.status = 'sent' or (seen.status = 'delivered' and seen.correcting is not null and seen.confirmed_at is null) then return seen.reference; end if;
  if not (seen.status = 'confirmed' or (seen.status = 'delivered' and seen.correcting is not null)) then raise exception 'closed' using errcode = 'P0001'; end if;
  if p_confirmed_at is not null and p_confirmed_at <> seen.confirmed_at then raise exception 'stale' using errcode = 'P0001'; end if;
  if clock_timestamp() > seen.undo_until
    or (seen.correcting is null and exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued'))
  then raise exception 'undo_expired' using errcode = 'P0001'; end if;
  update public.orders o set
    status = case when seen.status = 'delivered' then 'delivered' else 'sent' end,
    confirmed_at = null,
    undo_until = null
  where o.id = seen.id;
  update public.order_confirmations c set undone_at = now()
  where c.order_id = seen.id and c.undone_at is null and c.invoice_id is null;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'undo_confirm', 'order', seen.id, jsonb_build_object('reference', seen.reference));
  return seen.reference;
end;
$$;

-- The order's lines as a new version of the invoice under the same number, the version in force kept whole.
create function private.revise_invoice(p_invoice uuid, p_order uuid, p_by uuid, p_reason text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  inv public.invoices;
  settings public.business_settings;
  printer uuid;
begin
  select * into inv from public.invoices i where i.id = p_invoice for update;
  insert into public.invoice_revisions (invoice_id, revision, business_id, contents, pdf_path, reason, replaced_by)
  select inv.id, inv.revision, inv.business_id,
    jsonb_build_object('date', inv.date, 'total_cents', inv.total_cents, 'bill_to', inv.bill_to, 'ship_to', inv.ship_to,
      'items', coalesce((select jsonb_agg(to_jsonb(x) - 'business_id' - 'location_id' order by x.position) from public.invoice_items x where x.invoice_id = inv.id), '[]'::jsonb)),
    inv.pdf_path, p_reason, p_by;
  delete from public.invoice_items x where x.invoice_id = inv.id;
  perform private.write_invoice_lines(inv.id, p_order, inv.language);
  update public.invoices i set
    revision = inv.revision + 1,
    total_cents = (select sum(x.amount_cents) from public.invoice_items x where x.invoice_id = inv.id),
    pdf_path = null
  where i.id = inv.id;
  select * into settings from public.business_settings s where s.business_id = inv.business_id;
  if settings.print_automatically then
    select p.id into printer from public.printers p where p.business_id = inv.business_id and p.is_default and p.active;
    if printer is not null then
      insert into public.print_jobs (business_id, invoice_id, printer_id, revision, automatic, submit_key)
      values (inv.business_id, inv.id, printer, inv.revision + 1, true, gen_random_uuid());
    end if;
  end if;
end;
$$;
revoke execute on function private.revise_invoice(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function private.revise_invoice(uuid, uuid, uuid, text) to service_role;

-- Issuing once the time to undo has passed: a first invoice, one replacing the voided one, or the next revision.
create or replace function public.issue_invoice(p_confirmation uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  asked public.order_confirmations;
  o public.orders;
  made uuid;
  revising boolean;
begin
  select * into asked from public.order_confirmations c where c.id = p_confirmation;
  if not found then return null; end if;
  select * into o from public.orders x where x.id = asked.order_id for update;
  select * into asked from public.order_confirmations c where c.id = p_confirmation for update;
  revising := o.correcting ->> 'method' = 'revise';
  if asked.undone_at is not null or asked.invoice_id is not null or o.status not in ('confirmed', 'delivered')
    or clock_timestamp() < coalesce(o.undo_until, asked.confirmed_at + interval '2 minutes')
    or (not revising and exists (select 1 from public.invoices i where i.order_id = o.id and i.status = 'issued'))
    or exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents is null)
    or not exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents > 0)
  then return null; end if;

  if revising then
    made := (o.correcting ->> 'invoice_id')::uuid;
    perform private.revise_invoice(made, o.id, asked.confirmed_by, o.correcting ->> 'reason');
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (o.business_id, asked.confirmed_by, 'system', 'revise_invoice', 'invoice', made,
      jsonb_build_object('number', o.correcting ->> 'number', 'revision', (select i.revision from public.invoices i where i.id = made),
        'reference', o.reference, 'reason', o.correcting ->> 'reason'));
  elsif o.correcting is not null then
    made := private.write_invoice(o.id, asked.confirmed_by, (o.correcting ->> 'invoice_id')::uuid);
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (o.business_id, asked.confirmed_by, 'system', 'reissue_invoice', 'invoice', made,
      jsonb_build_object('number', (select i.number from public.invoices i where i.id = made), 'replaces', o.correcting ->> 'number',
        'reference', o.reference, 'reason', o.correcting ->> 'reason'));
  else
    made := private.write_invoice(o.id, asked.confirmed_by, null);
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (o.business_id, asked.confirmed_by, 'system', 'issue_invoice', 'invoice', made,
      jsonb_build_object('number', (select i.number from public.invoices i where i.id = made), 'reference', o.reference));
  end if;
  update public.order_confirmations c set invoice_id = made where c.id = asked.id;
  update public.orders x set correcting = null where x.id = o.id;
  return made;
end;
$$;
