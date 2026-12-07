-- More filters, Payment (payments-spec.md, section 10; build plan P.2): orders whose issued invoice is
-- Unpaid, Partly paid, Paid or Overdue, any one of those asked. search_orders gains p_payment, from
-- its live definition by exact text; the old signature is dropped and the grants given again. The views
-- bar also takes the Unpaid view built in.

do $$
declare
  definition text;
  anchors text[] := array[
    $a$p_sent_by text DEFAULT NULL::text)$a$,
    $a$      and (
        p_words is null or p_words = ''$a$];
  changes text[] := array[
    $c$p_sent_by text DEFAULT NULL::text, p_payment text[] DEFAULT NULL::text[])$c$,
    $c$      -- What its invoice still owes: any one asked; Overdue is owed past its due date.
      and (p_payment is null or cardinality(p_payment) = 0 or exists (
        select 1 from public.invoice_balances ib
        where ib.order_id = o.id
          and (ib.status = any (p_payment) or ('overdue' = any (p_payment) and ib.days_overdue > 0))))
      and (
        p_words is null or p_words = ''$c$];
begin
  select pg_get_functiondef('public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer, text, text, text, bigint, bigint, bigint, bigint, text, text[], text)'::regprocedure)
  into definition;
  for i in 1 .. cardinality(anchors) loop
    if (length(definition) - length(replace(definition, anchors[i], ''))) / length(anchors[i]) <> 1 then
      raise exception 'search_orders does not hold the expected text exactly once: %', anchors[i];
    end if;
    definition := replace(definition, anchors[i], changes[i]);
  end loop;
  drop function public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer, text, text, text, bigint, bigint, bigint, bigint, text, text[], text);
  execute definition;
end;
$$;

revoke execute on function public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer, text, text, text, bigint, bigint, bigint, bigint, text, text[], text, text[]) from public, anon;
grant execute on function public.search_orders(uuid, text, date, date, text[], uuid, uuid, uuid, text, boolean, integer, integer, text, text, text, bigint, bigint, bigint, bigint, text, text[], text, text[]) to authenticated;

-- The Unpaid view built in (payments-spec.md, section 10): a person may keep it on their views bar.
-- set_view_bar from its live definition by exact text; same signature, so its grants stay.
do $$
declare
  definition text;
  anchor text := $a$if v_view in ('ready', 'needsLook', 'confirmed') then$a$;
begin
  select pg_get_functiondef('public.set_view_bar(uuid, uuid, text[])'::regprocedure) into definition;
  if (length(definition) - length(replace(definition, anchor, ''))) / length(anchor) <> 1 then
    raise exception 'set_view_bar does not hold the expected text exactly once: %', anchor;
  end if;
  execute replace(definition, anchor, $c$if v_view in ('ready', 'needsLook', 'confirmed', 'unpaid') then$c$);
end;
$$;
