-- Glass and custom greys (owner, 2026-12-05): brand.toolbarGlass and brand.sheetGlass, each a strength
-- from 0 (solid) to 100, and brand.greyColor, the color whose hue the greys take when they lean
-- custom. Kept in branding with the other brand settings. The settings save function learns the
-- three names; nothing else in it changes. Changed from its live definition, by exact text, once.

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
  $old$'brand.primaryText', 'brand.secondaryText',$old$,
  $new$'brand.primaryText', 'brand.secondaryText', 'brand.greyColor', 'brand.toolbarGlass', 'brand.sheetGlass',$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$|| case when p_values ? 'brand.secondaryText' then jsonb_build_object('secondaryText', p_values -> 'brand.secondaryText') else '{}' end)$old$,
  $new$|| case when p_values ? 'brand.secondaryText' then jsonb_build_object('secondaryText', p_values -> 'brand.secondaryText') else '{}' end
      || case when p_values ? 'brand.greyColor' then jsonb_build_object('greyColor', p_values -> 'brand.greyColor') else '{}' end
      || case when p_values ? 'brand.toolbarGlass' then jsonb_build_object('toolbarGlass', p_values -> 'brand.toolbarGlass') else '{}' end
      || case when p_values ? 'brand.sheetGlass' then jsonb_build_object('sheetGlass', p_values -> 'brand.sheetGlass') else '{}' end)$new$);

drop function private.rewrite_function(text, text, text, text);
