-- Roles and permissions, step A2: the business's own actions ask the one check. Each office and
-- driver action that asked "is this person office?" (or "staff", or "may invoice") now asks for the
-- one permission it needs, through `private.require`. What each person may do does not change: their
-- roles, filled in A1, hold exactly what they did before. The customers' own actions (sending,
-- changing and signing their orders) move in A2b.
--
-- Each function keeps its body; only the one line naming the old check changes, rewritten here from
-- the function as it is in the database, and the migration stops if any line is not where expected.

-- The one check, for an action: the person's membership in the business when they hold the
-- permission; nothing for Stellara's own staff setting a business up; refused otherwise.
create function private.require(p_user uuid, p_business uuid, p_permission text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  found_id uuid;
begin
  select m.id into found_id from public.memberships m join public.roles r on r.id = m.role_id
  where m.user_id = p_user and m.business_id = p_business and m.removed_at is null and p_permission = any (r.permissions)
  for share of m;
  if found_id is not null then return found_id; end if;
  if private.can(p_user, p_business, p_permission) then return null; end if;
  raise exception 'not_allowed' using errcode = 'P0001';
end;
$$;
revoke execute on function private.require(uuid, uuid, text) from public, anon, authenticated;
grant execute on function private.require(uuid, uuid, text) to service_role;

-- Which permission each action needs, in place of the check it asked before.
do $$
declare
  wanted record;
  definition text;
  changed text;
begin
  for wanted in
    select * from (values
      ('save_business_settings', 'private.settings_editor(p_user, p_business)', 'settings.manage'),
      ('save_delivery_times', 'private.office_member(p_user, p_business)', 'settings.manage'),
      ('save_printer', 'private.settings_editor(p_user, p_business)', 'printing.manage'),
      ('remove_printer', 'private.settings_editor(p_user, p_business)', 'printing.manage'),
      ('add_member', 'private.settings_editor(p_user, p_business)', 'team.manage'),
      ('change_member', 'private.settings_editor(p_user, p_business)', 'team.manage'),
      ('save_client', 'private.settings_editor(p_user, p_business)', 'clients.manage'),
      ('save_location', 'private.settings_editor(p_user, p_business)', 'clients.manage'),
      ('add_client_member', 'private.settings_editor(p_user, p_business)', 'clients.manage'),
      ('change_client_member', 'private.settings_editor(p_user, p_business)', 'clients.manage'),
      ('save_route', 'private.settings_editor(p_user, p_business)', 'routes.manage'),
      ('remove_route', 'private.settings_editor(p_user, p_business)', 'routes.manage'),
      ('set_route_stops', 'private.settings_editor(p_user, p_business)', 'routes.manage'),
      ('set_day_driver', 'private.settings_editor(p_user, p_business)', 'routes.manage'),
      ('move_stop_for_day', 'private.settings_editor(p_user, p_business)', 'routes.manage'),
      ('save_office_order', 'private.office_member(p_user, p_business)', 'orders.edit'),
      ('confirm_order', 'private.invoicing_member(p_user, p_business)', 'orders.invoice'),
      ('undo_confirm', 'private.office_member(p_user, p_business)', 'orders.edit'),
      ('set_loaded', 'private.staff_member(p_user, p_business)', 'loading.mark'),
      ('set_stop_order', 'private.staff_member(p_user, p_business)', 'drive.open')
    ) as v (name, old_check, permission)
  loop
    select pg_get_functiondef(p.oid) into definition
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = wanted.name;
    if definition is null then raise exception 'Function % not found', wanted.name; end if;
    if (length(definition) - length(replace(definition, wanted.old_check, ''))) / length(wanted.old_check) <> 1 then
      raise exception 'Function % does not ask % exactly once', wanted.name, wanted.old_check;
    end if;
    changed := replace(definition, wanted.old_check, format('private.require(p_user, p_business, %L)', wanted.permission));
    execute changed;
  end loop;
end;
$$;

-- What the driver's screens ask: may this person invoice here.
create or replace function public.may_invoice(p_business uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.can((select auth.uid()), p_business, 'orders.invoice')
$$;

-- "Drivers may invoice" in Negocio now sets the ready-made driver role, until the roles screen
-- takes its place (A4): on, the role may invoice; off, it may not.
create function private.drivers_invoice_follows()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.drivers_may_invoice is distinct from old.drivers_may_invoice then
    update public.roles r set permissions = case
      when new.drivers_may_invoice then array(select distinct unnest(r.permissions || array['orders.invoice']))
      else array_remove(r.permissions, 'orders.invoice')
    end
    where r.business_id = new.business_id and r.ready = 'driver';
  end if;
  return new;
end;
$$;
revoke execute on function private.drivers_invoice_follows() from public, anon, authenticated;
create trigger drivers_invoice_follows after update of drivers_may_invoice on public.business_settings
for each row execute function private.drivers_invoice_follows();
