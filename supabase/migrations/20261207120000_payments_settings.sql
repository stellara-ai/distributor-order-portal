-- Payments P.3 (payments-spec.md, sections 5 to 7): the business's payment and statement settings
-- saved with its other settings, a client's own terms (and, later, its grouping, receipts and what its
-- people see), and its billing contacts. Each function checks the person again and writes the audit log.

-- Rewrites a function from its live definition, replacing text that must occur exactly once.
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

-- ---------------------------------------------------------------------------
-- Business → Payments: saved with the other settings
-- ---------------------------------------------------------------------------

select private.rewrite_function('public', 'save_business_settings',
  $old$    'channels.sms', 'channels.whatsapp'
  ];$old$,
  $new$    'channels.sms', 'channels.whatsapp',
    'payments.terms', 'payments.methods', 'payments.receipts', 'payments.customersSee',
    'statements.day', 'statements.sending', 'statements.includes', 'statements.grouping', 'statements.copyTo', 'statements.attach',
    'accountant.email'
  ];$new$);

select private.rewrite_function('public', 'save_business_settings',
  $old$    drivers_may_invoice = coalesce((p_values ->> 'drivers.mayInvoice')::boolean, s.drivers_may_invoice),$old$,
  $new$    drivers_may_invoice = coalesce((p_values ->> 'drivers.mayInvoice')::boolean, s.drivers_may_invoice),
    -- payments.terms is kept as terms; the statement settings under statements.
    payments = s.payments
      || coalesce((select jsonb_object_agg(substr(c.key, 10), c.value) from jsonb_each(p_values) c where c.key like 'payments.%'), '{}')
      || case when exists (select 1 from jsonb_each(p_values) c where c.key like 'statements.%')
        then jsonb_build_object('statements', coalesce(s.payments -> 'statements', '{}')
          || (select jsonb_object_agg(substr(c.key, 12), c.value) from jsonb_each(p_values) c where c.key like 'statements.%'))
        else '{}' end,
    -- The business's own accountant, for copies of statements; null clears it.
    accountant = case when p_values ? 'accountant.email'
      then jsonb_strip_nulls(s.accountant || jsonb_build_object('email', p_values -> 'accountant.email')) else s.accountant end,$new$);

drop function private.rewrite_function(text, text, text, text);

-- ---------------------------------------------------------------------------
-- Someone who keeps clients or payments: either one may change a client's terms and billing contacts
-- ---------------------------------------------------------------------------

create function private.require_clients_or_payments(p_user uuid, p_business uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  return private.require(p_user, p_business, 'payments.manage');
exception when sqlstate 'P0001' then
  return private.require(p_user, p_business, 'clients.manage');
end;
$$;

-- ---------------------------------------------------------------------------
-- A client's own terms, statement grouping, receipts and what its people see; null is the business's
-- ---------------------------------------------------------------------------

create function public.save_client_payments(p_user uuid, p_via text, p_business uuid, p_client uuid, p_payments jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := private.require_clients_or_payments(p_user, p_business);
  setting text;
  before jsonb;
begin
  if jsonb_typeof(p_payments) <> 'object' then raise exception 'invalid' using errcode = 'P0001'; end if;
  for setting in select jsonb_object_keys(p_payments) loop
    if not setting = any (array['terms', 'grouping', 'receipts', 'customersSee']) then raise exception 'invalid' using errcode = 'P0001'; end if;
  end loop;
  if (p_payments ? 'terms' and jsonb_typeof(p_payments -> 'terms') <> 'null' and (p_payments ->> 'terms') not in ('0', '7', '15', '30', '45', '60'))
    or (p_payments ? 'grouping' and jsonb_typeof(p_payments -> 'grouping') <> 'null' and (p_payments ->> 'grouping') not in ('client', 'location'))
    or (p_payments ? 'receipts' and jsonb_typeof(p_payments -> 'receipts') not in ('null', 'boolean'))
    or (p_payments ? 'customersSee' and jsonb_typeof(p_payments -> 'customersSee') not in ('null', 'boolean'))
  then raise exception 'invalid' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.clients c where c.id = p_client and c.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select s.payments into before from public.client_settings s where s.client_id = p_client;
  insert into public.client_settings (client_id, business_id, payments)
  values (p_client, p_business, jsonb_strip_nulls(p_payments))
  on conflict (client_id) do update set payments = jsonb_strip_nulls(public.client_settings.payments || p_payments);

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'change_settings', 'client', p_client, jsonb_build_object('before', coalesce(before, '{}'), 'after', p_payments));
end;
$$;

-- ---------------------------------------------------------------------------
-- A client's billing contacts: the list as it should be. One left out is kept, inactive.
-- ---------------------------------------------------------------------------

create function private.billing_contacts_of(p_client uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'name', b.name, 'email', b.email,
    'receivesStatements', b.receives_statements, 'receivesReceipts', b.receives_receipts) order by b.created_at, b.email), '[]')
  from public.client_billing_contacts b
  where b.client_id = p_client and b.active
$$;

create function public.save_billing_contacts(p_user uuid, p_via text, p_business uuid, p_client uuid, p_contacts jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := private.require_clients_or_payments(p_user, p_business);
  before jsonb;
  after jsonb;
begin
  if jsonb_typeof(p_contacts) <> 'array' or jsonb_array_length(p_contacts) > 20 then raise exception 'invalid' using errcode = 'P0001'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_contacts) e
    where jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'email') <> 'string'
      or jsonb_typeof(e -> 'receivesStatements') <> 'boolean' or jsonb_typeof(e -> 'receivesReceipts') <> 'boolean'
  ) then raise exception 'invalid' using errcode = 'P0001'; end if;
  -- The client is locked, so two people saving at once take turns.
  perform 1 from public.clients c where c.id = p_client and c.business_id = p_business for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- A contact named by its id must still be one of the client's: else the screen is out of date.
  if exists (
    select 1 from jsonb_array_elements(p_contacts) e
    where e ? 'id' and not exists (
      select 1 from public.client_billing_contacts b
      where b.id::text = e ->> 'id' and b.client_id = p_client and b.active)
  ) then raise exception 'stale' using errcode = 'P0001'; end if;

  before := private.billing_contacts_of(p_client);
  begin
    update public.client_billing_contacts b set active = false
    where b.client_id = p_client and b.active
      and not exists (select 1 from jsonb_array_elements(p_contacts) e where e ->> 'id' = b.id::text);
    update public.client_billing_contacts b set
      name = nullif(btrim(e ->> 'name'), ''),
      email = btrim(e ->> 'email'),
      receives_statements = (e ->> 'receivesStatements')::boolean,
      receives_receipts = (e ->> 'receivesReceipts')::boolean
    from jsonb_array_elements(p_contacts) e
    where e ->> 'id' = b.id::text;
    insert into public.client_billing_contacts (business_id, client_id, name, email, receives_statements, receives_receipts)
    select p_business, p_client, nullif(btrim(e ->> 'name'), ''), btrim(e ->> 'email'), (e ->> 'receivesStatements')::boolean, (e ->> 'receivesReceipts')::boolean
    from jsonb_array_elements(p_contacts) e
    where not e ? 'id';
  exception when unique_violation or check_violation then
    -- The same email twice, or one that is not an email.
    raise exception 'invalid' using errcode = 'P0001';
  end;
  after := private.billing_contacts_of(p_client);

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'change_billing_contacts', 'client', p_client, jsonb_build_object('before', before, 'after', after));
  return after;
end;
$$;

revoke execute on function
  private.require_clients_or_payments(uuid, uuid), private.billing_contacts_of(uuid),
  public.save_client_payments(uuid, text, uuid, uuid, jsonb),
  public.save_billing_contacts(uuid, text, uuid, uuid, jsonb)
from public, anon, authenticated;
grant execute on function
  public.save_client_payments(uuid, text, uuid, uuid, jsonb),
  public.save_billing_contacts(uuid, text, uuid, uuid, jsonb)
to service_role;
