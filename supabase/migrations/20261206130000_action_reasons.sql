-- The business's own reasons to cancel an order and to void or revise an invoice (owner,
-- 2026-12-06), Other always last, and whether Other needs words for each:
--   cancel, correction:                  the lists; unset, the app's usual ones in the person's language.
--   cancelOtherWords, correctionOtherWords: false and true until the business says otherwise.
-- The use cases apply them; save_business_settings changes from its live definition, by exact text, once.

alter table public.business_settings add column reasons jsonb not null default '{}' check (jsonb_typeof(reasons) = 'object');
grant select (reasons) on public.business_settings to authenticated;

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
  $old$'invoices.numbering', 'invoices.firstNumber', 'invoices.waitMinutes', 'invoices.pacaNotice', 'invoices.correctionMethod',$old$,
  $new$'invoices.numbering', 'invoices.firstNumber', 'invoices.waitMinutes', 'invoices.pacaNotice', 'invoices.correctionMethod',
    'reasons.cancel', 'reasons.cancelOtherWords', 'reasons.correction', 'reasons.correctionOtherWords',$new$);
select private.rewrite_function('public', 'save_business_settings',
  $old$    correction_method = coalesce(p_values ->> 'invoices.correctionMethod', s.correction_method),$old$,
  $new$    correction_method = coalesce(p_values ->> 'invoices.correctionMethod', s.correction_method),
    reasons = s.reasons
      || case when p_values ? 'reasons.cancel' then jsonb_build_object('cancel', p_values -> 'reasons.cancel') else '{}' end
      || case when p_values ? 'reasons.cancelOtherWords' then jsonb_build_object('cancelOtherWords', p_values -> 'reasons.cancelOtherWords') else '{}' end
      || case when p_values ? 'reasons.correction' then jsonb_build_object('correction', p_values -> 'reasons.correction') else '{}' end
      || case when p_values ? 'reasons.correctionOtherWords' then jsonb_build_object('correctionOtherWords', p_values -> 'reasons.correctionOtherWords') else '{}' end,$new$);

drop function private.rewrite_function(text, text, text, text);
