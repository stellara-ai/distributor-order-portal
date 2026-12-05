-- The rest of a business's look (owner, 2026-12-05): how its greys lean (brand.neutral: auto, plain,
-- warm or cool), the shape of its corners (brand.shape: square, rounded or round) and its font
-- (brand.font). Kept in branding with its colors, which every screen already reads. The settings save
-- function learns the three names; nothing else in it changes. Changed from its live definition, by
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
  $old$'brand.barStyle', 'brand.barColor', 'brand.bottomBar',$old$,
  $new$'brand.barStyle', 'brand.barColor', 'brand.bottomBar', 'brand.neutral', 'brand.shape', 'brand.font',$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$|| case when p_values ? 'brand.bottomBar' then jsonb_build_object('bottomBar', p_values -> 'brand.bottomBar') else '{}' end)$old$,
  $new$|| case when p_values ? 'brand.bottomBar' then jsonb_build_object('bottomBar', p_values -> 'brand.bottomBar') else '{}' end
      || case when p_values ? 'brand.neutral' then jsonb_build_object('neutral', p_values -> 'brand.neutral') else '{}' end
      || case when p_values ? 'brand.shape' then jsonb_build_object('shape', p_values -> 'brand.shape') else '{}' end
      || case when p_values ? 'brand.font' then jsonb_build_object('font', p_values -> 'brand.font') else '{}' end)$new$);

drop function private.rewrite_function(text, text, text, text);
