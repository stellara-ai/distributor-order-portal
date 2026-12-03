-- An invoiced order is not canceled: its invoice is voided first (which sends it back to be invoiced),
-- then it may be canceled. Nor while its invoice waits out its time to undo: Undo comes first.
-- Owner's call, 2026-12-03. The office's cancel no longer voids anything itself.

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
  'save_office_order',
  $old$  if p_action <> 'office_cancel' and seen.correcting is null
    and exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued') then
    raise exception 'invoiced' using errcode = 'P0001';
  end if;$old$,
  $new$  if p_action <> 'office_cancel' and seen.correcting is null
    and exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued') then
    raise exception 'invoiced' using errcode = 'P0001';
  end if;
  -- Canceling: never with an invoice in force (void it first), nor while one waits out its time to undo.
  if p_action = 'office_cancel' and (
    exists (select 1 from public.invoices i where i.order_id = seen.id and i.status = 'issued')
    or exists (select 1 from public.order_confirmations c where c.order_id = seen.id and c.undone_at is null and c.invoice_id is null)
  ) then
    raise exception 'invoiced' using errcode = 'P0001';
  end if;$new$
);

select private.rewrite_function(
  'save_office_order',
  $old$    -- An invoice issued for it is voided, saying why; one waiting out its time to undo is never issued.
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
$old$,
  $new$    -- Nothing to void: an invoiced order is refused above.
    null;
$new$
);

drop function private.rewrite_function(text, text, text);

-- Void invoice can cancel the order in the same step (owner, 2026-12-03): one switch on the sheet.
drop function public.correct_invoice(uuid, text, uuid, text, int, text, text);
create function public.correct_invoice(
  p_user uuid, p_via text, p_business uuid, p_reference text, p_seen_revision int, p_reason text, p_method text default null, p_cancel boolean default false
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
  -- Canceling with it: only a voided invoice lets the order go, and a cancel's reason is at most 200.
  if p_cancel and char_length(why) > 200 then raise exception 'invalid' using errcode = 'P0001'; end if;

  select s.correction_method into method from public.business_settings s where s.business_id = p_business;
  if method is null or method = 'ask' then
    if p_method is null or p_method not in ('void_and_replace', 'revise') then raise exception 'invalid' using errcode = 'P0001'; end if;
    method := p_method;
  end if;
  if p_cancel and method <> 'void_and_replace' then raise exception 'invalid' using errcode = 'P0001'; end if;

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

  if p_cancel then
    -- Voided and canceled at once: told as the business's own cancel, with the same reason.
    update public.order_confirmations c set undone_at = now()
    where c.order_id = seen.id and c.undone_at is null and c.invoice_id is null;
    update public.orders o set
      status = 'canceled',
      cancel_reason = why,
      invoice_voided = true,
      correcting = null,
      revision = seen.revision + 1
    where o.id = seen.id;
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (p_business, who, p_via, 'office_cancel', 'order', seen.id,
      jsonb_build_object('reference', seen.reference, 'before', to_jsonb(seen), 'reason', why));
    return seen.reference;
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
revoke execute on function public.correct_invoice(uuid, text, uuid, text, int, text, text, boolean) from public, anon, authenticated;
