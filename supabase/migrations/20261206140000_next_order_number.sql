-- The business sets the number its next order takes (owner, 2026-12-06), as it does the next invoice's.
-- It never goes back over a number already used, so no two orders share one; the screen asks before
-- saving it. The counter, business_settings.next_order_number, already exists. save_business_settings
-- changes from its live definition, by exact text.

create function private.rewrite_function(p_schema text, p_name text, p_old text, p_new text) returns void language plpgsql as $$
declare definition text;
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = p_schema and p.proname = p_name;
  if definition is null then raise exception 'Function %.% not found', p_schema, p_name; end if;
  if (length(definition) - length(replace(definition, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'Function %.% does not hold the expected text exactly once', p_schema, p_name;
  end if;
  execute replace(definition, p_old, p_new);
end;
$$;

select private.rewrite_function('public', 'save_business_settings',
  $old$    'reasons.cancel', 'reasons.cancelOtherWords',$old$,
  $new$    'orders.nextNumber', 'reasons.cancel', 'reasons.cancelOtherWords',$new$);
select private.rewrite_function('public', 'save_business_settings',
  $old$  update public.businesses b set$old$,
  $new$  -- The next order number never goes back over one already used.
  if p_values ? 'orders.nextNumber' then
    wanted := (p_values ->> 'orders.nextNumber')::bigint;
    if exists (
      select 1 from public.orders o
      where o.business_id = p_business and o.reference ~ '^[0-9]+$' and o.reference::bigint >= wanted
    ) then raise exception 'number_used' using errcode = 'P0001'; end if;
  end if;

  update public.businesses b set$new$);
select private.rewrite_function('public', 'save_business_settings',
  $old$    next_invoice_number = coalesce((p_values ->> 'invoices.firstNumber')::bigint, s.next_invoice_number),$old$,
  $new$    next_invoice_number = coalesce((p_values ->> 'invoices.firstNumber')::bigint, s.next_invoice_number),
    next_order_number = coalesce((p_values ->> 'orders.nextNumber')::bigint, s.next_order_number),$new$);

drop function private.rewrite_function(text, text, text, text);
