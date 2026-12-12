-- The office's reasons are its own (owner, 2026-12-12: protect the business first). Why it canceled an
-- order, why it is correcting an order's invoice and why it voided an invoice move to tables only the
-- business's staff read; a customer, who reads its orders and invoices, finds them empty. Whatever writes
-- them (save_office_order, correct_invoice, tests) keeps writing the old place: a trigger moves the words
-- across as the row is saved. Issuing a corrected invoice reads the correction's reason from its new place.

create table public.order_office_reasons (
  order_id uuid primary key references public.orders (id) on delete cascade deferrable initially deferred,
  business_id uuid not null references public.businesses (id) on delete cascade,
  cancel_reason text check (char_length(cancel_reason) between 1 and 200),
  correcting_reason text
);
create table public.invoice_void_reasons (
  invoice_id uuid primary key references public.invoices (id) on delete cascade deferrable initially deferred,
  business_id uuid not null references public.businesses (id) on delete cascade,
  reason text not null check (char_length(reason) <= 500)
);

alter table public.order_office_reasons enable row level security;
alter table public.invoice_void_reasons enable row level security;
create policy "Staff read the business's reasons on an order" on public.order_office_reasons
  for select to authenticated using (business_id in (select private.my_businesses('{admin,driver}')));
create policy "Staff read why the business voided an invoice" on public.invoice_void_reasons
  for select to authenticated using (business_id in (select private.my_businesses('{admin,driver}')));
revoke all on public.order_office_reasons, public.invoice_void_reasons from anon;
revoke insert, update, delete, truncate on public.order_office_reasons, public.invoice_void_reasons from authenticated;

create function private.move_order_reasons() returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.cancel_reason is not null then
    insert into public.order_office_reasons (order_id, business_id, cancel_reason) values (new.id, new.business_id, new.cancel_reason)
    on conflict (order_id) do update set cancel_reason = excluded.cancel_reason;
    new.cancel_reason := null;
  end if;
  if new.correcting ? 'reason' then
    insert into public.order_office_reasons (order_id, business_id, correcting_reason) values (new.id, new.business_id, new.correcting ->> 'reason')
    on conflict (order_id) do update set correcting_reason = excluded.correcting_reason;
    new.correcting := new.correcting - 'reason';
  end if;
  return new;
end;
$function$;

create function private.move_void_reason() returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.void_reason is not null then
    insert into public.invoice_void_reasons (invoice_id, business_id, reason) values (new.id, new.business_id, new.void_reason)
    on conflict (invoice_id) do update set reason = excluded.reason;
    new.void_reason := null;
  end if;
  return new;
end;
$function$;

-- Why the office is correcting an order's invoice, for the revision it issues.
create function private.correcting_reason(p_order uuid) returns text
 language sql
 stable security definer
 set search_path to ''
as $function$
  select r.correcting_reason from public.order_office_reasons r where r.order_id = p_order
$function$;
revoke all on function private.correcting_reason(uuid) from public, anon, authenticated;

-- After `keep_invoice_locked` by name, so a lock is judged on the row as it was asked for.
create trigger move_order_reasons before insert or update of cancel_reason, correcting on public.orders
  for each row execute function private.move_order_reasons();
create trigger move_void_reason before insert or update of void_reason on public.invoices
  for each row execute function private.move_void_reason();

-- The reasons already written move across now. A void invoice is locked, so its lock waits for this one
-- statement: only the reason moves, and it is kept word for word.
insert into public.order_office_reasons (order_id, business_id, cancel_reason, correcting_reason)
  select id, business_id, cancel_reason, correcting ->> 'reason' from public.orders where cancel_reason is not null or correcting ? 'reason';
insert into public.invoice_void_reasons (invoice_id, business_id, reason)
  select id, business_id, void_reason from public.invoices where void_reason is not null;
alter table public.orders disable trigger move_order_reasons;
update public.orders set cancel_reason = null, correcting = correcting - 'reason' where cancel_reason is not null or correcting ? 'reason';
alter table public.orders enable trigger move_order_reasons;
alter table public.invoices disable trigger keep_invoice_locked;
alter table public.invoices disable trigger move_void_reason;
update public.invoices set void_reason = null where void_reason is not null;
alter table public.invoices enable trigger move_void_reason;
alter table public.invoices enable trigger keep_invoice_locked;

-- Issuing a corrected invoice: the live definition, its correction's reason read from its new place.
CREATE OR REPLACE FUNCTION public.issue_invoice(p_confirmation uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    perform private.revise_invoice(made, o.id, asked.confirmed_by, private.correcting_reason(o.id));
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (o.business_id, asked.confirmed_by, 'system', 'revise_invoice', 'invoice', made,
      jsonb_build_object('number', o.correcting ->> 'number', 'revision', (select i.revision from public.invoices i where i.id = made),
        'reference', o.reference, 'reason', private.correcting_reason(o.id)));
  elsif o.correcting is not null then
    made := private.write_invoice(o.id, asked.confirmed_by, (o.correcting ->> 'invoice_id')::uuid);
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (o.business_id, asked.confirmed_by, 'system', 'reissue_invoice', 'invoice', made,
      jsonb_build_object('number', (select i.number from public.invoices i where i.id = made), 'replaces', o.correcting ->> 'number',
        'reference', o.reference, 'reason', private.correcting_reason(o.id)));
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
$function$;

-- The history gives a customer no reason of the office's either: not why an invoice was voided or
-- corrected, nor why a credit memo was voided (the steps themselves start hidden from customers).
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
        'replaces', a.details ->> 'replaces', 'reason', case when (select office from viewer) then a.details ->> 'reason' end)),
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
      jsonb_strip_nulls(jsonb_build_object('memo', m.id, 'number', m.number, 'invoice', b.number, 'invoice_id', b.id, 'amount_cents', m.total_cents, 'reason', case when (select office from viewer) then m.void_reason end))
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

