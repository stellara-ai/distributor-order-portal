-- An order's money in its history (owner, 2026-12-07): every payment put on its invoice (with what the
-- invoice owed after it, so partial and paid in full read apart), every payment taken off it (bounced,
-- a mistake, moved, returned to credit by a memo, or the invoice voided or revised), every credit memo
-- issued and voided. Each step carries what it is about (the payment, the memo) so the history links
-- to it. Read from the ledger itself, not from audit_log, so each step is what this invoice got:
-- a check across five invoices shows on each of the five orders with its own share. Customers see
-- these steps too, without who did them (owner, 2026-12-07): credit memos always (they are emailed
-- them), payments only where the business lets them see balances (private.customers_see), and never
-- a payment's check number.
--
-- order_history's live definition (20261203100000_invoice_corrections.sql), with a `money` column and
-- four sources more; customer_sees_step's live definition with the four new steps.

create or replace function private.customer_sees_step(p_action text, p_before jsonb, p_after jsonb, p_changes_shown boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_action in ('submit_order', 'change_order', 'ask_to_cancel', 'withdraw_cancel', 'keep_order', 'cancel_order', 'office_cancel', 'confirm_order', 'move_delivery', 'record_delivery',
      'issue_invoice', 'void_invoice', 'reissue_invoice', 'revise_invoice',
      'payment_applied', 'payment_reversed', 'credit_memo_issued', 'credit_memo_voided')
    or (p_action in ('add_line', 'edit_line') and p_changes_shown and not private.only_prices_changed(p_before, p_after))
$$;

drop function public.order_history(uuid, text);
create function public.order_history(p_location uuid, p_reference text)
returns table (at timestamptz, action text, by_name text, by_office boolean, after jsonb, before jsonb, invoice jsonb, money jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  with place as (
    select l.id, l.business_id, l.client_id, coalesce(l.client_sees_changes, b.client_sees_changes) as open
    from public.locations l join public.businesses b on b.id = l.business_id
    where l.id = p_location
  ), allowed as (
    select
      exists (select 1 from place p where p.business_id in (select private.my_businesses('{admin,driver}'))) as staff,
      exists (select 1 from place p where p.id in (select private.my_locations())) as client,
      coalesce((select p.open from place p), false) as open,
      coalesce((select private.customers_see(p.business_id, p.client_id) from place p), false) as sees_money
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
        'method', pay.method, 'reference', case when (select staff from allowed) then pay.reference end, 'received_on', pay.received_on,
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
    where (select staff from allowed) or (select sees_money from allowed)
    union all
    -- A payment taken off the invoice: its share of it, and why.
    select r.id::text, r.reversed_at, 'payment_reversed', r.reversed_by, null::jsonb, null::jsonb,
      jsonb_strip_nulls(jsonb_build_object('payment', r.payment_id, 'invoice', b.number, 'amount_cents', r.amount_cents,
        'method', pay.method, 'reference', case when (select staff from allowed) then pay.reference end, 'received_on', pay.received_on,
        'kind', r.kind, 'reason', case when (select staff from allowed) then r.reason end))
    from bills b
    join public.payment_applications pa on pa.invoice_id = b.id
    join public.payment_reversals r on r.application_id = pa.id
    join public.payments pay on pay.id = pa.payment_id
    where (select staff from allowed) or (select sees_money from allowed)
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
    case when m.client_id is not null or (select staff from allowed) then m.name end,
    coalesce(m.client_id is null, true),
    f.after,
    f.before,
    f.invoice,
    f.money
  from framed f
  left join public.memberships m on m.id = f.membership_id
  where (select staff from allowed) or private.customer_sees_step(f.action, f.before, f.after, (select open from allowed))
  order by f.at, f.id
$$;

revoke execute on function public.order_history(uuid, text) from public, anon;
grant execute on function public.order_history(uuid, text) to authenticated, service_role;
