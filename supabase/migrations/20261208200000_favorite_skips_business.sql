-- Every table holds business_id (owner, 2026-12-08). A favorite set aside for the day ("Not today")
-- now carries its business, taken from its favorite. skip_favorite is rewritten from the function
-- as it is in the database; the migration stops if the line is not where expected.

alter table public.favorite_skips add column business_id uuid references public.businesses (id) on delete cascade;

update public.favorite_skips s
set business_id = f.business_id
from public.favorite_orders f
where f.id = s.favorite_id;

alter table public.favorite_skips alter column business_id set not null;

create function private.rewrite_in(p_schema text, p_name text, p_old text, p_new text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  definition text;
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

select private.rewrite_in('public', 'skip_favorite',
  'perform private.ordering_business(p_user, v_location);
  insert into public.favorite_skips (favorite_id, day, location_id) values (p_id, p_day, v_location)',
  'insert into public.favorite_skips (favorite_id, day, location_id, business_id)
  values (p_id, p_day, v_location, private.ordering_business(p_user, v_location))');

drop function private.rewrite_in(text, text, text, text);
