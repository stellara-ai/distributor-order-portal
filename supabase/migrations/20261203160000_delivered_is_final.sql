-- A delivered order is final (owner, 2026-12-03): once signed in person, signed on paper or marked
-- delivered, its invoice is not voided or revised, it is not canceled, and nothing is added to it.
-- A line sent without a price may still be priced (the server's use case allows only that); a
-- delivered order whose invoice was voided before this rule may still be invoiced again.
-- Deleting a whole transaction, if ever needed, will be its own owner-only tool.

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
  'correct_invoice',
  $old$  if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
$old$,
  $new$  if seen.revision is distinct from p_seen_revision then raise exception 'stale' using errcode = 'P0001'; end if;
  -- Delivered, it is final.
  if seen.status = 'delivered' then raise exception 'closed' using errcode = 'P0001'; end if;
$new$
);

select private.rewrite_function(
  'save_office_order',
  $old$  if p_action <> 'office_cancel' and seen.correcting is null$old$,
  $new$  -- Delivered, it is final: not canceled, nothing added (a missing price is given through edit_line, as the use case allows).
  if seen.status = 'delivered' and p_action in ('office_cancel', 'add_line', 'cancel_order', 'keep_order', 'move_delivery') then
    raise exception 'closed' using errcode = 'P0001';
  end if;
  if p_action <> 'office_cancel' and seen.correcting is null$new$
);

drop function private.rewrite_function(text, text, text);
