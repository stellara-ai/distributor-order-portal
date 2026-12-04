-- A new name typed in at signing may come with an email (owner, 2026-12-04), so that person is told
-- each time an invoice is signed in their name: kept on the contact, and an existing contact of that
-- name without one gets it. A contact is told whenever one is on file; the office's "new name" alert
-- says whether they can be told. Changed from the live definition, by exact text, once each.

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

select private.rewrite_function('public', 'record_delivery',
  $old$  new_signer boolean := false;$old$,
  $new$  new_signer boolean := false;
  -- A new name's email, as typed on the business's device: shaped like an address, else none.
  signer_email text := case when trim(coalesce(p_delivery ->> 'signer_email', '')) ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then left(trim(p_delivery ->> 'signer_email'), 254) end;$new$);

select private.rewrite_function('public', 'record_delivery',
  $old$      if signer is null then
        insert into public.location_contacts (business_id, location_id, name, role, approved_signer, added_at_delivery)
        values (place.business_id, place.id, signer_name, 'receives', true, true) returning id into signer;
        new_signer := true;
      end if;$old$,
  $new$      if signer is null then
        insert into public.location_contacts (business_id, location_id, name, role, approved_signer, added_at_delivery, email)
        values (place.business_id, place.id, signer_name, 'receives', true, true, signer_email) returning id into signer;
        new_signer := true;
      elsif signer_email is not null then
        update public.location_contacts c set email = signer_email where c.id = signer and c.email is null;
      end if;$new$);

-- A contact is told whenever they can be reached, a new one included.
select private.rewrite_function('public', 'record_delivery',
  $old$    elsif signer is not null and not new_signer then$old$,
  $new$    elsif signer is not null then$new$);

select private.rewrite_function('public', 'record_delivery',
  $old$  select place.business_id, k.kind, o.id, jsonb_build_object('delivery', made)$old$,
  $new$  select place.business_id, k.kind, o.id, jsonb_build_object('delivery', made)
    || case when k.kind = 'new_signer' then jsonb_build_object('told', signer_email is not null) else '{}'::jsonb end$new$);

drop function private.rewrite_function(text, text, text, text);
