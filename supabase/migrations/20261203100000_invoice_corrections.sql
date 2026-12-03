-- Correcting an issued invoice (owner, 2026-12-03; build spec section 8, "Correcting an issued invoice").
--
-- "Correct invoice" opens an invoiced order again, with a reason, under the business's correction method
-- (void and replace, revise, or chosen each time when it asks):
--   - void and replace: the invoice is voided at once (kept with its lines, its reason, who and when; it
--     counts as nothing anywhere); fixing the order and reissuing gives a new number that replaces it.
--   - revise: the invoice stays as it is until the order is reissued; then its current version is kept in
--     invoice_revisions (lines, total and PDF) and it becomes the next revision under the same number.
-- Until it is reissued the order is "being corrected": the office may change its lines, delivered or not
-- (until credit memos exist, owner 2026-12-03). The business's own cancel of an invoiced order voids the
-- invoice with the cancel's reason. Every invoice step (issued, voided, reissued, revised) is in the order's
-- history with its invoice, so the history can open it; customers see all but the opening of a revision.
-- A voided invoice's copy stamped VOID is drawn by the invoice worker into void_pdf_path, once.

alter table public.orders add column correcting jsonb
  check (correcting is null or (correcting ->> 'method' in ('void_and_replace', 'revise') and correcting ? 'invoice_id'));

alter table public.invoices add column void_pdf_path text;

-- A void invoice is frozen, except for its stamped copy, given once.
create or replace function private.keep_invoice_locked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  if (new.id, new.business_id, new.client_id, new.location_id, new.order_id, new.number, new.issued_at, new.issued_in, new.imported, new.replaces)
     is distinct from (old.id, old.business_id, old.client_id, old.location_id, old.order_id, old.number, old.issued_at, old.issued_in, old.imported, old.replaces)
  then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  if old.status = 'void' and new is distinct from old
     and not (old.void_pdf_path is null and new.void_pdf_path is not null
              and (to_jsonb(new) - 'void_pdf_path') = (to_jsonb(old) - 'void_pdf_path'))
  then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  if old.status <> 'void' and new.void_pdf_path is distinct from old.void_pdf_path then
    raise exception 'invoice_locked' using errcode = 'P0001';
  end if;
  if (new.date, new.ship_date, new.bill_to, new.ship_to, new.language, new.total_cents, new.revision)
     is distinct from (old.date, old.ship_date, old.bill_to, old.ship_to, old.language, old.total_cents, old.revision)
  then
    if new.revision <> old.revision + 1
       or not exists (select 1 from public.invoice_revisions r where r.invoice_id = old.id and r.revision = old.revision)
    then raise exception 'invoice_locked' using errcode = 'P0001'; end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Writing an invoice from its order: the first one, or the one that replaces a voided one
-- ---------------------------------------------------------------------------

create function private.write_invoice(p_order uuid, p_by uuid, p_replaces uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  o public.orders;
  place public.locations;
  customer public.clients;
  settings public.business_settings;
  lang text;
  made uuid;
  given text;
  printer uuid;
begin
  select * into o from public.orders x where x.id = p_order;
  select * into place from public.locations l where l.id = o.location_id;
  select * into customer from public.clients c where c.id = o.client_id;
  select * into settings from public.business_settings s where s.business_id = o.business_id;
  select coalesce(customer.document_language, b.default_document_language) into lang from public.businesses b where b.id = o.business_id;
  given := private.next_invoice_number(o.business_id, o.client_id);

  insert into public.invoices (business_id, client_id, location_id, order_id, number, date, ship_date, bill_to, ship_to, language, total_cents, issued_by, replaces)
  select o.business_id, o.client_id, o.location_id, o.id, given, o.delivery_date, o.delivery_date,
    case when place.bill_to is null
      then jsonb_build_object('name', customer.name, 'address', to_jsonb(customer.billing_address))
      else jsonb_build_object('name', place.bill_to[1], 'address', to_jsonb(place.bill_to[2:]))
    end,
    jsonb_build_object('name', place.name, 'address', to_jsonb(place.address)),
    lang,
    (select sum((i.unit_price_cents::bigint * i.quantity + 500) / 1000) from public.order_items i where i.order_id = o.id and i.quantity > 0),
    p_by, p_replaces
  returning id into made;

  perform private.write_invoice_lines(made, o.id, lang);

  if settings.print_automatically then
    select p.id into printer from public.printers p where p.business_id = o.business_id and p.is_default and p.active;
    if printer is not null then
      insert into public.print_jobs (business_id, invoice_id, printer_id, revision, automatic, submit_key)
      values (o.business_id, made, printer, 1, true, gen_random_uuid());
    end if;
  end if;
  return made;
end;
$$;

-- The order's lines as the invoice prints them, in its document's language.
create function private.write_invoice_lines(p_invoice uuid, p_order uuid, p_language text)
returns void
language sql
set search_path = ''
as $$
  insert into public.invoice_items (
    business_id, invoice_id, location_id, position, order_item_id, product_id, item_code, description, unit, quantity, unit_price_cents, amount_cents
  )
  select i.business_id, p_invoice, i.location_id, (row_number() over (order by i.position, i.id)) - 1, i.id, i.product_id, coalesce(p.item_code, ''),
    case p_language when 'es' then i.name_es else i.name_en end, case p_language when 'es' then i.unit_es else i.unit_en end,
    i.quantity, i.unit_price_cents, (i.unit_price_cents::bigint * i.quantity + 500) / 1000
  from public.order_items i
  left join public.products p on p.id = i.product_id
  where i.order_id = p_order and i.quantity > 0
$$;

-- Only the server's own functions write an invoice: the worker issuing it, and a reissue.
revoke execute on function private.write_invoice(uuid, uuid, uuid), private.write_invoice_lines(uuid, uuid, text) from public, anon, authenticated;
grant execute on function private.write_invoice(uuid, uuid, uuid), private.write_invoice_lines(uuid, uuid, text) to service_role;

-- Issuing once the time to undo has passed: unchanged, now through write_invoice.
create or replace function public.issue_invoice(p_confirmation uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  asked public.order_confirmations;
  o public.orders;
  made uuid;
begin
  select * into asked from public.order_confirmations c where c.id = p_confirmation;
  if not found then return null; end if;
  select * into o from public.orders x where x.id = asked.order_id for update;
  select * into asked from public.order_confirmations c where c.id = p_confirmation for update;
  if asked.undone_at is not null or asked.invoice_id is not null or o.status not in ('confirmed', 'delivered')
    or clock_timestamp() < coalesce(o.undo_until, asked.confirmed_at + interval '2 minutes')
    or exists (select 1 from public.invoices i where i.order_id = o.id and i.status = 'issued')
    or exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents is null)
    or not exists (select 1 from public.order_items i where i.order_id = o.id and i.quantity > 0 and i.unit_price_cents > 0)
  then return null; end if;

  made := private.write_invoice(o.id, asked.confirmed_by, null);
  update public.order_confirmations c set invoice_id = made where c.id = asked.id;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (o.business_id, asked.confirmed_by, 'system', 'issue_invoice', 'invoice', made,
    jsonb_build_object('number', (select i.number from public.invoices i where i.id = made), 'reference', o.reference));
  return made;
end;
$$;

-- ---------------------------------------------------------------------------
-- Correct invoice: open the order again, voiding now or revising at reissue
-- ---------------------------------------------------------------------------

create function public.correct_invoice(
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
  -- Asked twice (a retry): already open.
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
    correcting = jsonb_build_object('invoice_id', inv.id, 'number', inv.number, 'method', method, 'reason', why, 'by', who, 'at', now()),
    revision = seen.revision + 1
  where o.id = seen.id;
  return seen.reference;
end;
$$;
revoke execute on function public.correct_invoice(uuid, text, uuid, text, int, text, text) from public, anon, authenticated;

-- Reissue: a new number replacing the voided one, or the next revision of the same one.
create function public.reissue_invoice(p_user uuid, p_via text, p_business uuid, p_reference text, p_seen_revision int)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'orders.invoice');
  seen public.orders;
  inv public.invoices;
  made uuid;
  printer uuid;
  settings public.business_settings;
begin
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Asked twice (a retry): already reissued.
  if seen.correcting is null then return seen.reference; end if;
  if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
  if seen.status = 'canceled' then raise exception 'closed' using errcode = 'P0001'; end if;
  if exists (select 1 from public.order_items i where i.order_id = seen.id and i.quantity > 0 and i.unit_price_cents is null)
    or not exists (select 1 from public.order_items i where i.order_id = seen.id and i.quantity > 0 and i.unit_price_cents > 0)
  then raise exception 'not_invoiceable' using errcode = 'P0001'; end if;
  select * into inv from public.invoices i where i.id = (seen.correcting ->> 'invoice_id')::uuid for update;

  if seen.correcting ->> 'method' = 'void_and_replace' then
    made := private.write_invoice(seen.id, who, inv.id);
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (p_business, who, p_via, 'reissue_invoice', 'invoice', made,
      jsonb_build_object('number', (select i.number from public.invoices i where i.id = made), 'replaces', inv.number,
        'reference', seen.reference, 'reason', seen.correcting ->> 'reason'));
  else
    if inv.status <> 'issued' then raise exception 'not_issued' using errcode = 'P0001'; end if;
    -- The version that was in force is kept whole, then the invoice takes the order's lines as its next revision.
    insert into public.invoice_revisions (invoice_id, revision, business_id, contents, pdf_path, reason, replaced_by)
    select inv.id, inv.revision, inv.business_id,
      jsonb_build_object('date', inv.date, 'total_cents', inv.total_cents, 'bill_to', inv.bill_to, 'ship_to', inv.ship_to,
        'items', coalesce((select jsonb_agg(to_jsonb(x) - 'business_id' - 'location_id' order by x.position) from public.invoice_items x where x.invoice_id = inv.id), '[]'::jsonb)),
      inv.pdf_path, seen.correcting ->> 'reason', who;
    delete from public.invoice_items x where x.invoice_id = inv.id;
    perform private.write_invoice_lines(inv.id, seen.id, inv.language);
    update public.invoices i set
      revision = inv.revision + 1,
      total_cents = (select sum(x.amount_cents) from public.invoice_items x where x.invoice_id = inv.id),
      pdf_path = null
    where i.id = inv.id;
    made := inv.id;
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (p_business, who, p_via, 'revise_invoice', 'invoice', inv.id,
      jsonb_build_object('number', inv.number, 'revision', inv.revision + 1, 'reference', seen.reference, 'reason', seen.correcting ->> 'reason'));
    select * into settings from public.business_settings s where s.business_id = p_business;
    if settings.print_automatically then
      select p.id into printer from public.printers p where p.business_id = p_business and p.is_default and p.active;
      if printer is not null then
        insert into public.print_jobs (business_id, invoice_id, printer_id, revision, automatic, submit_key)
        values (p_business, inv.id, printer, inv.revision + 1, true, gen_random_uuid());
      end if;
    end if;
  end if;

  update public.orders o set correcting = null, revision = seen.revision + 1 where o.id = seen.id;
  perform private.wake_invoice_worker();
  return seen.reference;
end;
$$;
revoke execute on function public.reissue_invoice(uuid, text, uuid, text, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The office's changes: allowed on an invoiced order while it is being corrected; its own cancel of an
-- invoiced order voids the invoice with the cancel's reason
-- ---------------------------------------------------------------------------

create or replace function public.save_office_order(p_user uuid, p_via text, p_action text, p_business uuid, p_reference text, p_seen_revision integer, p_order jsonb, p_price jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'orders.edit');
  seen public.orders;
  price_list uuid;
  voided public.invoices;
begin
  if p_action not in ('edit_line', 'add_line', 'cancel_order', 'keep_order', 'move_delivery', 'office_cancel') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select * into seen from public.orders o where o.business_id = p_business and o.reference = p_reference for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if seen.revision is distinct from p_seen_revision or seen.status is distinct from p_order ->> 'seen_status' then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  if p_action <> 'office_cancel' and seen.correcting is null
    and exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued') then
    raise exception 'invoiced' using errcode = 'P0001';
  end if;
  if seen.status = 'canceled'
    or (p_action in ('cancel_order', 'keep_order', 'move_delivery') and seen.status <> 'sent')
    or (p_action = 'office_cancel' and coalesce(char_length(p_order ->> 'cancel_reason'), 0) not between 1 and 200) then
    raise exception 'closed' using errcode = 'P0001';
  end if;

  if p_action = 'office_cancel' then
    -- An invoice issued for it is voided, saying why; one waiting out its time to undo is never issued.
    update public.invoices i set status = 'void', void_reason = p_order ->> 'cancel_reason', voided_at = now(), voided_by = who
    where i.order_id = seen.id and i.status = 'issued'
    returning * into voided;
    if voided.id is not null then
      insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
      values (p_business, who, p_via, 'void_invoice', 'invoice', voided.id,
        jsonb_build_object('number', voided.number, 'reference', seen.reference, 'reason', p_order ->> 'cancel_reason'));
    end if;
    update public.order_confirmations c set undone_at = now()
    where c.order_id = seen.id and c.undone_at is null and c.invoice_id is null;
  end if;

  update public.orders o set
    status = case when p_action in ('cancel_order', 'office_cancel') then 'canceled' else seen.status end,
    cancel_reason = case when p_action = 'office_cancel' then p_order ->> 'cancel_reason' else o.cancel_reason end,
    correcting = case when p_action = 'office_cancel' then null else o.correcting end,
    delivery_date = (p_order ->> 'delivery_date')::date,
    moved_from = (p_order ->> 'moved_from')::date,
    moved_at = (p_order ->> 'moved_at')::timestamptz,
    cancel_request = nullif(p_order -> 'cancel_request', 'null'),
    revision = seen.revision + 1
  where o.id = seen.id;

  if p_action in ('edit_line', 'add_line') then
    delete from public.order_items oi
    where oi.order_id = seen.id and not exists (
      select 1 from jsonb_array_elements(p_order -> 'items') i
      where (i ->> 'product_id')::uuid = oi.product_id
        or (i ->> 'product_id' is null and oi.product_id is null and (i ->> 'id')::uuid = oi.id)
    );
    insert into public.order_items (
      id, business_id, order_id, location_id, position, product_id, name_en, name_es, unit_en, unit_es, quantity,
      unit_price_cents, original_quantity, removal_reason, changed_at, added_at, match_source
    )
    select coalesce(kept.id, (i.line ->> 'id')::uuid, gen_random_uuid()), p_business, seen.id, seen.location_id, i.n - 1,
      (i.line ->> 'product_id')::uuid, i.line ->> 'name_en', i.line ->> 'name_es', i.line ->> 'unit_en', i.line ->> 'unit_es',
      (i.line ->> 'quantity')::int, (i.line ->> 'unit_price_cents')::int, (i.line ->> 'original_quantity')::int,
      i.line ->> 'removal_reason', (i.line ->> 'changed_at')::timestamptz, (i.line ->> 'added_at')::timestamptz,
      case when i.line ->> 'added_at' is null then 'tap' else 'office' end
    from jsonb_array_elements(p_order -> 'items') with ordinality as i(line, n)
    left join public.order_items kept on kept.order_id = seen.id and kept.product_id = (i.line ->> 'product_id')::uuid
    on conflict (id) do update set
      position = excluded.position, quantity = excluded.quantity, unit_price_cents = excluded.unit_price_cents,
      original_quantity = excluded.original_quantity, removal_reason = excluded.removal_reason, changed_at = excluded.changed_at
    where public.order_items.order_id = excluded.order_id
      and public.order_items.product_id is not distinct from excluded.product_id;
    -- An id that belongs to another order's line changes nothing there, and fails here.
    if (select count(*) from public.order_items oi where oi.order_id = seen.id) <> jsonb_array_length(p_order -> 'items') then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
    update public.order_items oi set substitutes = replaced.id
    from jsonb_array_elements(p_order -> 'items') i
    join public.order_items replaced on replaced.order_id = seen.id
      and coalesce(replaced.product_id, replaced.id) = (i ->> 'substitutes')::uuid
    where oi.order_id = seen.id and oi.added_at is not null
      and coalesce(oi.product_id, oi.id) = coalesce((i ->> 'product_id')::uuid, (i ->> 'id')::uuid);
  end if;

  if p_price is not null then
    select coalesce(l.price_list_id, c.price_list_id) into price_list
    from public.locations l join public.clients c on c.id = l.client_id where l.id = seen.location_id;
    insert into public.price_list_items (price_list_id, product_id, business_id, price_cents)
    select price_list, (p_price ->> 'product_id')::uuid, p_business, (p_price ->> 'price_cents')::int where price_list is not null
    on conflict (price_list_id, product_id) do nothing;
    if found then
      insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
      values (p_business, who, p_via, 'save_price', 'price_list', price_list, p_price);
    end if;
  end if;

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, p_action, 'order', seen.id, jsonb_build_object('reference', seen.reference, 'before', to_jsonb(seen))
      || case when p_action = 'office_cancel' then jsonb_build_object('reason', p_order ->> 'cancel_reason') else '{}'::jsonb end);
  return seen.reference;
end;
$$;

-- ---------------------------------------------------------------------------
-- The order's history: its invoice steps too, each naming its invoice
-- ---------------------------------------------------------------------------

drop function public.order_history(uuid, text);
create function public.order_history(p_location uuid, p_reference text)
returns table (at timestamptz, action text, by_name text, by_office boolean, after jsonb, before jsonb, invoice jsonb)
language sql stable security definer
set search_path = ''
as $$
  with place as (
    select l.id, l.business_id, coalesce(l.client_sees_changes, b.client_sees_changes) as open
    from public.locations l join public.businesses b on b.id = l.business_id
    where l.id = p_location
  ), allowed as (
    select
      exists (select 1 from place p where p.business_id in (select private.my_businesses('{admin,driver}'))) as staff,
      exists (select 1 from place p where p.id in (select private.my_locations())) as client,
      coalesce((select p.open from place p), false) as open
  ), steps as (
    select a.id, a.at, a.action, a.membership_id, a.details -> 'after' as after, null::jsonb as invoice
    from public.audit_log a
    join public.orders o on o.id = a.entity_id
    join place p on p.id = o.location_id and p.business_id = a.business_id
    where a.entity = 'order' and o.reference = p_reference
      and ((select staff from allowed) or (select client from allowed))
    union all
    select a.id, a.at, a.action, a.membership_id, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('id', a.entity_id, 'number', a.details ->> 'number', 'revision', (a.details ->> 'revision')::int,
        'replaces', a.details ->> 'replaces', 'reason', a.details ->> 'reason'))
    from public.audit_log a
    join public.invoices i on i.id = a.entity_id
    join public.orders o on o.id = i.order_id
    join place p on p.id = o.location_id and p.business_id = a.business_id
    where a.entity = 'invoice' and o.reference = p_reference
      and a.action in ('issue_invoice', 'void_invoice', 'open_revision', 'reissue_invoice', 'revise_invoice')
      and ((select staff from allowed) or (select client from allowed))
  ), framed as (
    select s.*,
      (select e.after from steps e where e.after is not null and (e.at, e.id) < (s.at, s.id) order by e.at desc, e.id desc limit 1) as before
    from steps s
  )
  select f.at, f.action,
    case when m.client_id is not null or (select staff from allowed) then m.name end,
    coalesce(m.client_id is null, true),
    f.after,
    f.before,
    f.invoice
  from framed f
  left join public.memberships m on m.id = f.membership_id
  where (select staff from allowed) or private.customer_sees_step(f.action, f.before, f.after, (select open from allowed))
  order by f.at, f.id
$$;
revoke execute on function public.order_history(uuid, text) from public, anon;
grant execute on function public.order_history(uuid, text) to authenticated, service_role;

-- A customer sees each invoice step but the office opening a revision (only its result counts to them).
create or replace function private.customer_sees_step(p_action text, p_before jsonb, p_after jsonb, p_changes_shown boolean)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_action in ('submit_order', 'change_order', 'ask_to_cancel', 'withdraw_cancel', 'keep_order', 'cancel_order', 'office_cancel', 'confirm_order', 'move_delivery', 'record_delivery',
      'issue_invoice', 'void_invoice', 'reissue_invoice', 'revise_invoice')
    or (p_action in ('add_line', 'edit_line') and p_changes_shown and not private.only_prices_changed(p_before, p_after))
$$;

-- ---------------------------------------------------------------------------
-- Notices: a corrected invoice tells the customer (with the invoice in force) and the office
-- ---------------------------------------------------------------------------

create or replace function private.notification_event_ok(event text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'order_canceled_by_office',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed', 'invoice_issued', 'invoice_corrected',
    'driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved',
    'photo_ready', 'photo_failed'
  )
$$;

create or replace function private.queue_notification_events()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  the_order uuid := case when new.entity = 'order' then new.entity_id end;
  events text[];
begin
  if new.entity = 'invoice' then
    select i.order_id into the_order from public.invoices i where i.id = new.entity_id;
  end if;
  if the_order is null then return new; end if;

  events := case new.action
    when 'submit_order' then array['order_new', 'driver_order_new']
    when 'change_order' then array['order_changed_by_chef', 'driver_order_changed']
    when 'ask_to_cancel' then array['cancel_requested']
    when 'issue_invoice' then array['order_confirmed', 'invoice_issued']
    when 'reissue_invoice' then array['invoice_corrected', 'invoice_issued']
    when 'revise_invoice' then array['invoice_corrected', 'invoice_issued']
    when 'edit_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'add_line' then array['order_changed_by_office', 'driver_order_changed']
    when 'move_delivery' then array['delivery_moved', 'driver_delivery_moved']
    when 'cancel_order' then array['cancel_answered', 'driver_order_canceled']
    when 'office_cancel' then array['order_canceled_by_office', 'driver_order_canceled']
    when 'keep_order' then array['cancel_answered']
    when 'record_delivery' then array['order_delivered', 'delivery_signed']
    else array[]::text[]
  end;

  insert into public.notification_events (business_id, audit_id, event, order_id, actor_membership_id, details)
  select new.business_id, new.id, e, the_order, new.membership_id,
    jsonb_build_object('action', new.action)
      || (new.details - 'after' - 'before')
      || jsonb_strip_nulls(jsonb_build_object('was_delivery_date', new.details -> 'before' ->> 'delivery_date'))
  from unnest(events) as e
  on conflict (audit_id, event) do nothing;
  return new;
end;
$$;
revoke execute on function private.queue_notification_events() from public, anon, authenticated;

-- A location's page may turn the new customer notice off, as the other customer notices.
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
select private.rewrite_function('save_location_settings',
  $old$('order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered')$old$,
  $new$('order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'invoice_corrected')$new$);
drop function private.rewrite_function(text, text, text);
