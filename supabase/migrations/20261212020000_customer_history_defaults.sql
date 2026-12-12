-- What a customer sees of an order's history (owner, 2026-12-12): protect the business first.
-- 1. By default customers no longer see the office's product changes, invoice corrections or credit
--    memos; a business may still turn any of them on, for all, a client or a location.
-- 2. The office's typed reason for canceling is never shown to a customer.
-- 3. The office seeing as a customer reads the history as that customer does
--    (`customer_order_history`), not its own.
-- 4. `customer_events`: whether a location's customers see the office's product and day changes,
--    so the order list's notes and the lines' marks follow the same switches as the history.
-- Function bodies are the live definitions, rewritten in place.

create or replace function private.event_start(p_side text, p_event text, p_setting text)
 returns boolean
 language sql
 immutable
 set search_path to ''
as $function$
  select case
    when p_setting = 'who' then false
    when p_setting <> 'page' then false
    when p_side = 'customers' and p_event in ('invoice_undone', 'payment', 'payment_taken_off',
      'products_changed', 'invoice_voided', 'invoice_corrected', 'credit', 'credit_voided') then false
    else true
  end
$function$;

create or replace function private.order_history_for(p_location uuid, p_reference text, p_as_customer boolean)
 returns table(at timestamp with time zone, action text, by_name text, by_office boolean, after jsonb, before jsonb, invoice jsonb, money jsonb, tucked boolean)
 language sql
 stable security definer
 set search_path to ''
as $function$
  with place as (
    select l.id, l.business_id, l.client_id
    from public.locations l
    where l.id = p_location
  ), allowed as (
    select
      exists (select 1 from place p where p.business_id in (select private.my_businesses('{admin,driver}'))) as staff,
      exists (select 1 from place p where p.id in (select private.my_locations())) as client
  ), viewer as (
    -- The office reads its own history, unless it sees as a customer.
    select (select staff from allowed) and not p_as_customer as office
  ), bills as (
    -- The order's invoices, every one it has had.
    select i.id, i.number, i.total_cents
    from public.invoices i
    join public.orders o on o.id = i.order_id
    join place p on p.id = o.location_id and p.business_id = i.business_id
    where o.reference = p_reference
      and ((select staff from allowed) or (select client from allowed))
  ), steps as (
    -- Ids as text: the audit's are numbers, the ledger's uuids; they only break ties of time.
    select a.id::text as id, a.at, a.action, a.membership_id, a.details -> 'after' as after, null::jsonb as invoice, null::jsonb as money
    from public.audit_log a
    join public.orders o on o.id = a.entity_id
    join place p on p.id = o.location_id and p.business_id = a.business_id
    where a.entity = 'order' and o.reference = p_reference
      and ((select staff from allowed) or (select client from allowed))
    union all
    select a.id::text, a.at, a.action, a.membership_id, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('id', a.entity_id, 'number', a.details ->> 'number', 'revision', (a.details ->> 'revision')::int,
        'replaces', a.details ->> 'replaces', 'reason', a.details ->> 'reason')),
      null::jsonb
    from public.audit_log a
    join public.invoices i on i.id = a.entity_id
    join public.orders o on o.id = i.order_id
    join place p on p.id = o.location_id and p.business_id = a.business_id
    where a.entity = 'invoice' and o.reference = p_reference
      and a.action in ('issue_invoice', 'void_invoice', 'open_revision', 'reissue_invoice', 'revise_invoice')
      and ((select staff from allowed) or (select client from allowed))
    union all
    -- A payment put on the invoice, and what the invoice owed once it was.
    select pa.id::text, pa.applied_at, 'payment_applied', pa.applied_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('payment', pa.payment_id, 'invoice', b.number, 'amount_cents', pa.amount_cents,
        'method', pay.method, 'reference', case when (select office from viewer) then pay.reference end, 'received_on', pay.received_on,
        'owed_after_cents', greatest(0, b.total_cents
          - (select coalesce(sum(m.total_cents), 0) from public.credit_memos m
             where m.invoice_id = b.id and m.status <> 'draft' and m.created_at <= pa.applied_at and (m.voided_at is null or m.voided_at > pa.applied_at))
          - (select coalesce(sum(x.amount_cents), 0) from public.payment_applications x
             where x.invoice_id = b.id and (x.applied_at, x.id) <= (pa.applied_at, pa.id))
          + (select coalesce(sum(r.amount_cents), 0) from public.payment_reversals r join public.payment_applications x on x.id = r.application_id
             where x.invoice_id = b.id and r.reversed_at <= pa.applied_at))))
    from bills b
    join public.payment_applications pa on pa.invoice_id = b.id
    join public.payments pay on pay.id = pa.payment_id
    where (select staff from allowed) or (select client from allowed)
    union all
    -- A payment taken off the invoice: its share of it, and why.
    select r.id::text, r.reversed_at, 'payment_reversed', r.reversed_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('payment', r.payment_id, 'invoice', b.number, 'amount_cents', r.amount_cents,
        'method', pay.method, 'reference', case when (select office from viewer) then pay.reference end, 'received_on', pay.received_on,
        'kind', r.kind, 'reason', case when (select office from viewer) then r.reason end))
    from bills b
    join public.payment_applications pa on pa.invoice_id = b.id
    join public.payment_reversals r on r.application_id = pa.id
    join public.payments pay on pay.id = pa.payment_id
    where (select staff from allowed) or (select client from allowed)
    union all
    -- A credit memo issued on the invoice, with its lines.
    select m.id::text, m.created_at, 'credit_memo_issued', m.issued_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('memo', m.id, 'number', m.number, 'invoice', b.number, 'invoice_id', b.id, 'amount_cents', m.total_cents,
        'note', nullif(btrim(m.memo), ''),
        'lines', (select coalesce(jsonb_agg(jsonb_build_object('description', it.description, 'unit', it.unit, 'quantity', c.quantity, 'reason', c.reason,
            'amount_cents', (c.unit_price_cents::bigint * c.quantity + 500) / 1000) order by it.position), '[]'::jsonb)
          from public.credit_memo_items c join public.invoice_items it on it.id = c.invoice_item_id
          where c.credit_memo_id = m.id)))
    from bills b
    join public.credit_memos m on m.invoice_id = b.id and m.status <> 'draft'
    union all
    -- A credit memo voided, and why.
    select m.id::text, m.voided_at, 'credit_memo_voided', m.voided_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('memo', m.id, 'number', m.number, 'invoice', b.number, 'invoice_id', b.id, 'amount_cents', m.total_cents, 'reason', m.void_reason))
    from bills b
    join public.credit_memos m on m.invoice_id = b.id and m.status = 'void' and m.voided_at is not null
  ), framed as (
    select s.*,
      (select e.after from steps e where e.after is not null and (e.at, e.id) < (s.at, s.id) order by e.at desc, e.id desc limit 1) as before
    from steps s
  )
  select f.at, f.action,
    -- The customer sees who of the office did it where the event says so; else the business's name.
    case when m.client_id is not null or (select office from viewer)
      or private.event_on(p.business_id, p.id, 'customers', private.event_of_step(f.action), 'who') then m.name end,
    coalesce(m.client_id is null, true),
    -- The office's reason for canceling is its own (owner, 2026-12-12).
    case when (select office from viewer) then f.after else f.after - 'cancel_reason' end,
    case when (select office from viewer) then f.before else f.before - 'cancel_reason' end,
    f.invoice,
    f.money,
    -- The office's: a step its business turned off is tucked away, never gone.
    (select office from viewer) and not private.event_on(p.business_id, null, 'team', private.event_of_step(f.action), 'page')
  from framed f
  cross join place p
  left join public.memberships m on m.id = f.membership_id
  where (select office from viewer)
    or (private.customer_sees_step(f.action, f.before, f.after, true)
      and private.event_on(p.business_id, p.id, 'customers', private.event_of_step(f.action), 'page'))
  order by f.at, f.id
$function$;

revoke all on function private.order_history_for(uuid, text, boolean) from public, anon, authenticated;

/** An order's history as the signed-in person reads it: every step for the office, the customer's own steps for the location's people. */
create or replace function public.order_history(p_location uuid, p_reference text)
 returns table(at timestamp with time zone, action text, by_name text, by_office boolean, after jsonb, before jsonb, invoice jsonb, money jsonb, tucked boolean)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select * from private.order_history_for(p_location, p_reference, false)
$function$;

-- The history as the location's customers read it: for the office seeing as a customer.
create or replace function public.customer_order_history(p_location uuid, p_reference text)
 returns table(at timestamp with time zone, action text, by_name text, by_office boolean, after jsonb, before jsonb, invoice jsonb, money jsonb, tucked boolean)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select * from private.order_history_for(p_location, p_reference, true)
$function$;

revoke all on function public.customer_order_history(uuid, text) from public, anon;
grant execute on function public.customer_order_history(uuid, text) to authenticated, service_role;

-- Whether a location's customers see the office's product changes and day changes: the order list's notes and the lines' marks follow it.
create or replace function public.customer_events(p_location uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
    'products_changed', private.event_on(l.business_id, l.id, 'customers', 'products_changed', 'page'),
    'day_changed', private.event_on(l.business_id, l.id, 'customers', 'day_changed', 'page'),
    'kept', private.event_on(l.business_id, l.id, 'customers', 'kept', 'page'))
  from public.locations l
  where l.id = p_location
    and (l.id in (select private.my_locations()) or l.business_id in (select private.my_businesses('{admin,driver}')))
$function$;

revoke all on function public.customer_events(uuid) from public, anon;
grant execute on function public.customer_events(uuid) to authenticated, service_role;
