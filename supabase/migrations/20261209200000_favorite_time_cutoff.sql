-- A favorite's time is before the business's ordering cutoff (owner, 2026-12-09; core/favorites.ts
-- beforeCutoff): a favorite with days at or after it is refused. One with no days keeps any time.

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

select private.rewrite_function('public', 'set_favorite',
  $old$  perform private.ordering_business(p_user, v_location);$old$,
  $new$  perform private.ordering_business(p_user, v_location);
  if cardinality(p_days) > 0 and exists (
    select 1 from public.favorite_orders f join public.businesses b on b.id = f.business_id
    where f.id = p_id and b.order_cutoff is not null and p_at >= b.order_cutoff
  ) then
    raise exception 'invalid' using errcode = 'P0001', detail = 'Pick a time before the ordering cutoff.';
  end if;$new$);

drop function private.rewrite_function(text, text, text, text);
