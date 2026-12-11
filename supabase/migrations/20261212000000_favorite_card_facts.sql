-- Favorite cards (owner, 2026-12-12): who kept each favorite, by name, and when an order was last
-- sent from it, for the card's "Created by" and "Last order"; and picture cards' own look,
-- brand.productCard and brand.favoriteCard, kept in branding with the other brand settings. The
-- functions are changed from their live definitions, by exact text, once: save_favorite keeps the
-- maker's name; save_chef_order, on a new order sent from a favorite of the same location, marks the
-- favorite; save_business_settings learns the two settings.

alter table public.favorite_orders
  add column made_by_name text check (char_length(made_by_name) <= 200),
  add column last_ordered_at timestamptz;

-- Favorites kept before: the name of the person who kept them, where they still have a membership.
update public.favorite_orders f set made_by_name = m.name
from public.memberships m
where m.user_id = f.made_by and m.business_id = f.business_id and f.made_by_name is null;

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

select private.rewrite_function('public', 'save_favorite',
  $old$insert into public.favorite_orders (id, business_id, location_id, name, lines, from_order, made_by)
  values (p_id, v_business, p_location, btrim(p_name), p_lines, nullif(p_from, ''), p_user);$old$,
  $new$insert into public.favorite_orders (id, business_id, location_id, name, lines, from_order, made_by, made_by_name)
  values (p_id, v_business, p_location, btrim(p_name), p_lines, nullif(p_from, ''), p_user,
    (select m.name from public.memberships m where m.user_id = p_user and m.business_id = v_business and m.removed_at is null limit 1));$new$);

select private.rewrite_function('public', 'save_chef_order',
  $old$returning id into saved_id;$old$,
  $new$returning id into saved_id;
    -- Sent from a favorite of this location: the favorite's card says when it was last ordered.
    if nullif(p_order ->> 'favorite_id', '') is not null then
      update public.favorite_orders set last_ordered_at = now()
      where id = (p_order ->> 'favorite_id')::uuid and location_id = place.id;
    end if;$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$'brand.actionsTint', 'brand.actionsShape',$old$,
  $new$'brand.actionsTint', 'brand.actionsShape', 'brand.productCard', 'brand.favoriteCard',$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$|| case when p_values ? 'brand.actionsShape' then jsonb_build_object('actionsShape', p_values -> 'brand.actionsShape') else '{}' end)$old$,
  $new$|| case when p_values ? 'brand.actionsShape' then jsonb_build_object('actionsShape', p_values -> 'brand.actionsShape') else '{}' end
      || case when p_values ? 'brand.productCard' then jsonb_build_object('productCard', p_values -> 'brand.productCard') else '{}' end
      || case when p_values ? 'brand.favoriteCard' then jsonb_build_object('favoriteCard', p_values -> 'brand.favoriteCard') else '{}' end)$new$);

drop function private.rewrite_function(text, text, text, text);
