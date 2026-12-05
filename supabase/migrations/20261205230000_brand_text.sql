-- Words and icons on a business's colors (owner, 2026-12-05): brand.primaryText and
-- brand.secondaryText, each auto, white or black. Kept in branding with its colors. The settings save
-- function learns the two names; nothing else in it changes. Changed from its live definition, by
-- exact text, once.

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
  $old$'brand.neutral', 'brand.shape', 'brand.font',$old$,
  $new$'brand.neutral', 'brand.shape', 'brand.font', 'brand.primaryText', 'brand.secondaryText',$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$|| case when p_values ? 'brand.font' then jsonb_build_object('font', p_values -> 'brand.font') else '{}' end)$old$,
  $new$|| case when p_values ? 'brand.font' then jsonb_build_object('font', p_values -> 'brand.font') else '{}' end
      || case when p_values ? 'brand.primaryText' then jsonb_build_object('primaryText', p_values -> 'brand.primaryText') else '{}' end
      || case when p_values ? 'brand.secondaryText' then jsonb_build_object('secondaryText', p_values -> 'brand.secondaryText') else '{}' end)$new$);

drop function private.rewrite_function(text, text, text, text);
