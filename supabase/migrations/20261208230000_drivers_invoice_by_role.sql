-- Delivery people may invoice leaves Business settings (owner, 2026-12-08): whether anyone invoices
-- on the road is only their role's Invoice permission. The switch's trigger, which added or took
-- Invoice from the ready-made Delivery person role, goes; that role is made with Invoice, as the
-- switch's default was. Functions are rewritten from their definitions in the database; the
-- migration stops if a line is not where expected.

drop trigger drivers_invoice_follows on public.business_settings;
drop function private.drivers_invoice_follows();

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

select private.rewrite_in('private', 'seed_roles',
  $old$  drivers_invoice boolean := coalesce((select s.drivers_may_invoice from public.business_settings s where s.business_id = p_business), true);
$old$, '');
select private.rewrite_in('private', 'seed_roles',
  $old$array['drive.open', 'routes.assignable', 'loading.mark', 'deliveries.record'] || case when drivers_invoice then array['orders.invoice'] else '{}' end$old$,
  $new$array['drive.open', 'routes.assignable', 'loading.mark', 'deliveries.record', 'orders.invoice']$new$);

select private.rewrite_in('public', 'save_business_settings', $old$ 'notices.everyoneAtLocation', 'drivers.mayInvoice',$old$, $new$ 'notices.everyoneAtLocation',$new$);
select private.rewrite_in('public', 'save_business_settings',
  $old$    drivers_may_invoice = coalesce((p_values ->> 'drivers.mayInvoice')::boolean, s.drivers_may_invoice),
$old$, '');

drop function private.rewrite_in(text, text, text, text);

alter table public.business_settings drop column drivers_may_invoice;
