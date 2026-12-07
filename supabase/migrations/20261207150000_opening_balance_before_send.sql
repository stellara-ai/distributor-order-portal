-- Payments P.5 (payments-spec.md, section 11): no statement is sent before the business has set its
-- opening balance, whoever asks: the office, an agent or the clock. And the clock wakes the worker
-- for a statement to send by itself only when it can be sent: the opening balance set and someone to
-- send it to (before, one with no billing contact woke the worker every minute, to no end).
-- The opening balance is set once: asked again under another request it is refused, since it would
-- settle the invoices the first one left owed (the same request still answers as before).
-- Each function is rewritten from its live definition, the text replaced found exactly once.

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

-- Whether the business has set its opening balance.
create function private.opening_balance_set(p_business uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.business_settings s where s.business_id = p_business and s.opening_balance is not null)
$$;
revoke execute on function private.opening_balance_set(uuid) from public, anon, authenticated;
grant execute on function private.opening_balance_set(uuid) to service_role;

select private.rewrite_function('private', 'request_statement_rows',
  $old$  if kept.id is null or kept.status = 'canceled' or kept.pdf_path is null then raise exception 'stale' using errcode = 'P0001'; end if;$old$,
  $new$  if kept.id is null or kept.status = 'canceled' or kept.pdf_path is null then raise exception 'stale' using errcode = 'P0001'; end if;
  if not private.opening_balance_set(p_business) then raise exception 'invalid' using errcode = 'P0001'; end if;$new$);

select private.rewrite_function('public', 'send_statement_automatically',
  $old$     or exists (select 1 from public.statement_sends d where d.statement_id = kept.id)$old$,
  $new$     or exists (select 1 from public.statement_sends d where d.statement_id = kept.id)
     or not private.opening_balance_set(kept.business_id)$new$);

select private.rewrite_function('private', 'wake_statement_worker',
  $old$       and private.statement_setting(s.business_id, s.client_id, 'sending') = 'automatic')$old$,
  $new$       and private.statement_setting(s.business_id, s.client_id, 'sending') = 'automatic'
       and private.opening_balance_set(s.business_id)
       and exists (select 1 from public.client_billing_contacts c where c.client_id = s.client_id and c.active and c.receives_statements))$new$);

select private.rewrite_function('public', 'set_opening_balance',
  $old$  if kept ->> 'request' = p_request::text then return kept; end if;$old$,
  $new$  if kept ->> 'request' = p_request::text then return kept; end if;
  if kept is not null then raise exception 'stale' using errcode = 'P0001'; end if;$new$);

drop function private.rewrite_function(text, text, text, text);
