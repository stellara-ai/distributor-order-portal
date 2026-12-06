-- Top bar flat until scrolled (owner, 2026-12-06): brand.topBarFlatAtRest, true or false (the default),
-- kept in branding with the other brand settings. The settings save function learns the name; nothing
-- else in it changes. Changed from its live definition, by exact text, once. The top bar's glass rides
-- in brand.glass, which is stored whole, so it needs nothing here.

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
  $old$'brand.fieldStyle', 'brand.topBarDepth',$old$,
  $new$'brand.fieldStyle', 'brand.topBarDepth', 'brand.topBarFlatAtRest',$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$|| case when p_values ? 'brand.topBarDepth' then jsonb_build_object('topBarDepth', p_values -> 'brand.topBarDepth') else '{}' end)$old$,
  $new$|| case when p_values ? 'brand.topBarDepth' then jsonb_build_object('topBarDepth', p_values -> 'brand.topBarDepth') else '{}' end
      || case when p_values ? 'brand.topBarFlatAtRest' then jsonb_build_object('topBarFlatAtRest', p_values -> 'brand.topBarFlatAtRest') else '{}' end)$new$);

drop function private.rewrite_function(text, text, text, text);
