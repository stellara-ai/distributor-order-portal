-- Surfaces (owner, 2026-12-05): brand.glass (opacity and blur for the bottom bars, sheets, side panels
-- and modals), brand.card (border, its thickness, elevation, shadow spread) and brand.fieldStyle
-- (outlined, filled, underlined), kept in branding with the other brand settings; brand.buttonDepth
-- stays. The settings save function learns the three names; the old ones stay allowed until the app
-- that sends them is gone. Each business's old strengths are carried over: a strength s from 0 to 100
-- becomes opacity 100 - 34s/100 and blur 20s/100, sheet glass going to sheets and side panels alike;
-- Flat cards become elevation 0 and Lifted cards 70. The old values are left in place, unread.
-- Changed from its live definition, by exact text, once.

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
  $old$'brand.cardDepth', 'brand.buttonDepth',$old$,
  $new$'brand.cardDepth', 'brand.buttonDepth', 'brand.glass', 'brand.card', 'brand.fieldStyle',$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$|| case when p_values ? 'brand.buttonDepth' then jsonb_build_object('buttonDepth', p_values -> 'brand.buttonDepth') else '{}' end)$old$,
  $new$|| case when p_values ? 'brand.buttonDepth' then jsonb_build_object('buttonDepth', p_values -> 'brand.buttonDepth') else '{}' end
      || case when p_values ? 'brand.glass' then jsonb_build_object('glass', p_values -> 'brand.glass') else '{}' end
      || case when p_values ? 'brand.card' then jsonb_build_object('card', p_values -> 'brand.card') else '{}' end
      || case when p_values ? 'brand.fieldStyle' then jsonb_build_object('fieldStyle', p_values -> 'brand.fieldStyle') else '{}' end)$new$);

drop function private.rewrite_function(text, text, text, text);

-- One panel's glass from an old strength; none for solid or a value that is not a number.
create function pg_temp.glass_of(strength jsonb) returns jsonb language sql immutable as $$
  select case
    when jsonb_typeof(strength) = 'number' and (strength #>> '{}')::numeric > 0 then jsonb_build_object(
      'opacity', round(100 - 34 * least((strength #>> '{}')::numeric, 100) / 100)::int,
      'blur', round(20 * least((strength #>> '{}')::numeric, 100) / 100)::int)
  end
$$;

update public.businesses b set branding = b.branding
  || case when b.branding ? 'glass' then '{}'::jsonb else jsonb_build_object('glass', jsonb_strip_nulls(jsonb_build_object(
       'bars', pg_temp.glass_of(b.branding -> 'toolbarGlass'),
       'sheets', pg_temp.glass_of(b.branding -> 'sheetGlass'),
       'panels', pg_temp.glass_of(b.branding -> 'sheetGlass'),
       'modals', pg_temp.glass_of(b.branding -> 'dialogGlass')))) end
  || case when b.branding ? 'card' then '{}'::jsonb
       when b.branding ->> 'cardDepth' = 'flat' then jsonb_build_object('card', jsonb_build_object('elevation', 0))
       when b.branding ->> 'cardDepth' = 'lifted' then jsonb_build_object('card', jsonb_build_object('elevation', 70))
       else '{}'::jsonb end
where b.branding ?| array['toolbarGlass', 'sheetGlass', 'dialogGlass', 'cardDepth'];
