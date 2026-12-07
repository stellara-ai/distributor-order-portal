-- Statements (payments-spec.md, section 8; build plan P.4): preparing one for a client (or one of its
-- locations) on request and by the clock on the statement day, dropping a draft, keeping its files,
-- and sending it, one row per recipient per round so a retry never emails anyone twice.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

alter table public.statements
  -- Set when the business (or the client) prepares one statement per location.
  add column location_id uuid,
  -- The client's credit when prepared, taken off what is due; none on a location's statement.
  add column credit_cents bigint not null default 0 check (credit_cents >= 0),
  -- The client's document language when prepared.
  add column language text not null default 'en' check (language in ('en', 'es')),
  -- Why its files could not be built; cleared when they are.
  add column files_error text check (char_length(files_error) <= 500),
  -- The draft this one was prepared to replace.
  add column replaces uuid references public.statements (id),
  add foreign key (location_id, client_id, business_id) references public.locations (id, client_id, business_id);

-- One live statement per client (or location) per day: preparing twice the same day answers the first.
create unique index statements_one_a_day on public.statements
  (business_id, client_id, coalesce(location_id, '00000000-0000-0000-0000-000000000000'::uuid), as_of)
  where status <> 'canceled';
create index statements_without_files on public.statements (prepared_at) where status = 'draft' and pdf_path is null and files_error is null;

-- Each address a statement is sent to, per round: 1 the first send, then each Send again.
create table public.statement_sends (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  statement_id uuid not null,
  round integer not null check (round > 0),
  email text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  -- A copy (the business, its accountant, office people), not the client's contact.
  copy boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  error text check (char_length(error) <= 500),
  request_id uuid not null,
  requested_by uuid references public.memberships (id),
  requested_via text not null check (char_length(requested_via) between 1 and 40),
  created_at timestamptz not null default now(),
  sending_at timestamptz,
  sent_at timestamptz,
  foreign key (statement_id, business_id) references public.statements (id, business_id),
  unique (statement_id, round, email)
);
create index statement_sends_waiting on public.statement_sends (created_at) where status in ('waiting', 'sending');
create index on public.statement_sends (business_id, request_id);

-- The clock prepares a business's statements once on its statement day.
create table public.statement_runs (
  business_id uuid not null references public.businesses (id) on delete cascade,
  day date not null,
  at timestamptz not null default now(),
  primary key (business_id, day)
);

alter table public.statement_sends enable row level security;
alter table public.statement_runs enable row level security;
grant select on public.statement_sends to authenticated;
grant select, insert, update on public.statement_sends to service_role;
grant select, insert on public.statement_runs to service_role;
revoke delete, truncate on public.statement_sends from service_role;
create policy "The office reads statement sends" on public.statement_sends for select to authenticated
using (business_id in (select private.my_businesses('{admin}')));

-- ---------------------------------------------------------------------------
-- Preparing
-- ---------------------------------------------------------------------------

-- The statement settings in force for a client: grouping may be the client's own.
create function private.statement_setting(p_business uuid, p_client uuid, p_key text)
returns text
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    case when p_key = 'grouping' then (select s.payments ->> 'grouping' from public.client_settings s where s.client_id = p_client and s.payments ->> 'grouping' in ('client', 'location')) end,
    (select s.payments -> 'statements' ->> p_key from public.business_settings s where s.business_id = p_business),
    case p_key when 'grouping' then 'client' when 'includes' then 'owed' when 'sending' then 'review' when 'day' then '1' end)
$$;

-- Freezes what a client (or one location) owes as of a day into a new draft; null when nothing is owed.
-- No permission check: the callers check it (the office's request, or the clock).
create function private.prepare_statement_rows(p_business uuid, p_client uuid, p_location uuid, p_as_of date, p_who uuid, p_via text, p_request uuid, p_replaces uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  month_only boolean := private.statement_setting(p_business, p_client, 'includes') = 'month';
  first_day date := (date_trunc('month', p_as_of) - interval '1 month')::date;
  owed bigint;
  credit bigint := 0;
  numbered bigint;
  made uuid;
begin
  select coalesce(sum(i.owed_cents), 0) into owed from public.invoice_balances i
  where i.business_id = p_business and i.client_id = p_client and (p_location is null or i.location_id = p_location)
    and i.owed_cents > 0 and i.date <= p_as_of
    and (not month_only or (i.date >= first_day and i.date < date_trunc('month', p_as_of)::date));
  if owed = 0 then return null; end if;
  if p_location is null then
    select coalesce(sum(p.credit_cents), 0) into credit from public.payment_balances p where p.business_id = p_business and p.client_id = p_client;
  end if;

  update public.business_settings s set next_statement_number = s.next_statement_number + 1
  where s.business_id = p_business returning s.next_statement_number - 1 into numbered;

  insert into public.statements (business_id, client_id, location_id, number, as_of, total_cents, credit_cents, language, prepared_by, prepared_via, request_id, replaces)
  select p_business, p_client, p_location, numbered, p_as_of, owed, credit,
    coalesce(c.document_language, b.default_document_language, 'en'), p_who, p_via, p_request, p_replaces
  from public.clients c join public.businesses b on b.id = c.business_id
  where c.id = p_client and c.business_id = p_business
  returning id into made;

  insert into public.statement_invoices (statement_id, business_id, invoice_id, location_id, owed_cents, revision)
  select made, p_business, i.id, i.location_id, i.owed_cents, i.revision from public.invoice_balances i
  where i.business_id = p_business and i.client_id = p_client and (p_location is null or i.location_id = p_location)
    and i.owed_cents > 0 and i.date <= p_as_of
    and (not month_only or (i.date >= first_day and i.date < date_trunc('month', p_as_of)::date));

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, p_who, p_via, 'prepare_statement', 'statement', made,
    jsonb_build_object('client', p_client, 'location', p_location, 'number', numbered, 'as_of', p_as_of, 'total_cents', owed, 'credit_cents', credit, 'replaces', p_replaces));
  return made;
end;
$$;

-- The office prepares a statement as of a day (today when null); `p_replaces` prepares a draft again.
-- Answers { statement, number } or { statement: null } when nothing is owed. A retry, or asking again
-- the same day, answers the statement already prepared.
create function public.prepare_statement(p_user uuid, p_via text, p_business uuid, p_client uuid, p_location uuid, p_as_of date, p_replaces uuid, p_request uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
  day date := coalesce(p_as_of, private.business_today(p_business));
  existing uuid;
  made uuid;
begin
  select s.id into existing from public.statements s where s.business_id = p_business and s.request_id = p_request;
  if existing is not null then
    return (select jsonb_build_object('statement', s.id, 'number', s.number) from public.statements s where s.id = existing);
  end if;
  if day > private.business_today(p_business)
     or not exists (select 1 from public.clients c where c.id = p_client and c.business_id = p_business)
     or (p_location is not null and not exists (select 1 from public.locations l where l.id = p_location and l.client_id = p_client and l.business_id = p_business))
  then raise exception 'invalid' using errcode = 'P0001'; end if;

  if p_replaces is not null then
    update public.statements s set status = 'canceled', cancel_reason = null
    where s.id = p_replaces and s.business_id = p_business and s.client_id = p_client and s.status = 'draft'
      and s.location_id is not distinct from p_location;
    if not found then raise exception 'stale' using errcode = 'P0001'; end if;
    insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
    values (p_business, who, p_via, 'cancel_statement', 'statement', p_replaces, jsonb_build_object('prepared_again', true));
  end if;

  select s.id into existing from public.statements s
  where s.business_id = p_business and s.client_id = p_client and s.location_id is not distinct from p_location and s.as_of = day and s.status <> 'canceled';
  if existing is not null then
    return (select jsonb_build_object('statement', s.id, 'number', s.number) from public.statements s where s.id = existing);
  end if;

  made := private.prepare_statement_rows(p_business, p_client, p_location, day, who, p_via, p_request, p_replaces);
  if made is null then return jsonb_build_object('statement', null); end if;
  return (select jsonb_build_object('statement', s.id, 'number', s.number) from public.statements s where s.id = made);
end;
$$;

-- Drops a draft, with why. A sent statement is never changed.
create function public.cancel_statement(p_user uuid, p_via text, p_business uuid, p_statement uuid, p_reason text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
begin
  if nullif(btrim(p_reason), '') is null or char_length(p_reason) > 280 then raise exception 'invalid' using errcode = 'P0001'; end if;
  update public.statements s set status = 'canceled', cancel_reason = btrim(p_reason)
  where s.id = p_statement and s.business_id = p_business and s.status = 'draft'
    and not exists (select 1 from public.statement_sends d where d.statement_id = s.id and d.status in ('waiting', 'sending'));
  if not found then raise exception 'stale' using errcode = 'P0001'; end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'cancel_statement', 'statement', p_statement, jsonb_build_object('reason', btrim(p_reason)));
end;
$$;

-- The worker keeps a statement's files, or why they could not be built.
create function public.keep_statement_files(p_statement uuid, p_pdf text, p_sheet text, p_error text)
returns void
language sql
set search_path = ''
as $$
  update public.statements s set
    pdf_path = coalesce(p_pdf, s.pdf_path),
    sheet_path = coalesce(p_sheet, s.sheet_path),
    files_error = case when p_pdf is null then left(coalesce(p_error, 'not built'), 500) end
  where s.id = p_statement and s.pdf_path is null
$$;

-- ---------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------

-- Who a statement goes to: the addresses named, else the client's contacts who receive statements
-- and, on those, the copies the business keeps. Opens a round, or (Try again) puts the failed
-- addresses of the last round back to waiting. A retry of the same request answers its round.
create function private.request_statement_rows(p_business uuid, p_statement uuid, p_to text[], p_who uuid, p_via text, p_request uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  kept public.statements;
  last integer;
  next_round integer;
  copies jsonb;
  added integer;
begin
  select d.round into last from public.statement_sends d where d.business_id = p_business and d.request_id = p_request limit 1;
  if last is not null then return jsonb_build_object('round', last); end if;

  select * into kept from public.statements s where s.id = p_statement and s.business_id = p_business for update;
  if kept.id is null or kept.status = 'canceled' or kept.pdf_path is null then raise exception 'stale' using errcode = 'P0001'; end if;
  if exists (select 1 from public.statement_sends d where d.statement_id = p_statement and d.status in ('waiting', 'sending')) then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  select max(d.round) into last from public.statement_sends d where d.statement_id = p_statement;

  -- Try again: the last round's failed addresses, unchanged.
  if p_to is null and last is not null and exists (select 1 from public.statement_sends d where d.statement_id = p_statement and d.round = last and d.status = 'failed') then
    update public.statement_sends d set status = 'waiting', error = null, request_id = p_request
    where d.statement_id = p_statement and d.round = last and d.status = 'failed';
    return jsonb_build_object('round', last);
  end if;
  if p_to is null and kept.status = 'sent' then raise exception 'invalid' using errcode = 'P0001'; end if;

  next_round := coalesce(last, 0) + 1;
  if p_to is not null then
    insert into public.statement_sends (business_id, statement_id, round, email, request_id, requested_by, requested_via)
    select distinct p_business, p_statement, next_round, lower(btrim(t)), p_request, p_who, p_via from unnest(p_to) t
    where btrim(t) ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$';
  else
    insert into public.statement_sends (business_id, statement_id, round, email, request_id, requested_by, requested_via)
    select distinct p_business, p_statement, next_round, lower(c.email), p_request, p_who, p_via
    from public.client_billing_contacts c
    where c.business_id = p_business and c.client_id = kept.client_id and c.active and c.receives_statements;
    get diagnostics added = row_count;
    if added = 0 then raise exception 'invalid' using errcode = 'P0001'; end if;

    select coalesce(s.payments -> 'statements' -> 'copyTo', '{"business": true, "accountant": false, "people": []}') into copies
    from public.business_settings s where s.business_id = p_business;
    insert into public.statement_sends (business_id, statement_id, round, email, copy, request_id, requested_by, requested_via)
    select p_business, p_statement, next_round, lower(e.email), true, p_request, p_who, p_via
    from (
      select b.email from public.businesses b where b.id = p_business and coalesce((copies ->> 'business')::boolean, true)
      union select s.accountant ->> 'email' from public.business_settings s where s.business_id = p_business and coalesce((copies ->> 'accountant')::boolean, false)
      union select m.email from public.memberships m join public.roles r on r.id = m.role_id
        where m.business_id = p_business and m.removed_at is null and 'office.open' = any (r.permissions)
          and m.id::text in (select jsonb_array_elements_text(coalesce(copies -> 'people', '[]')))
    ) e
    where e.email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'
    on conflict (statement_id, round, email) do nothing;
  end if;
  if not exists (select 1 from public.statement_sends d where d.statement_id = p_statement and d.round = next_round) then
    raise exception 'invalid' using errcode = 'P0001';
  end if;

  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, p_who, p_via, 'send_statement', 'statement', p_statement,
    jsonb_build_object('round', next_round, 'again', last is not null,
      'to', (select jsonb_agg(d.email order by d.email) from public.statement_sends d where d.statement_id = p_statement and d.round = next_round and not d.copy)));
  return jsonb_build_object('round', next_round);
end;
$$;

-- The office sends a statement (or sends it again, to the addresses named).
create function public.request_statement_send(p_user uuid, p_via text, p_business uuid, p_statement uuid, p_to text[], p_request uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'payments.manage');
begin
  if p_to is not null and (cardinality(p_to) = 0 or cardinality(p_to) > 20) then raise exception 'invalid' using errcode = 'P0001'; end if;
  return private.request_statement_rows(p_business, p_statement, p_to, who, p_via, p_request);
end;
$$;

-- The worker sends a statement the clock prepared when the business sends them automatically.
-- Answers the round, or null when it is not to be sent that way (or has no contact).
create function public.send_statement_automatically(p_statement uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  kept public.statements;
begin
  select * into kept from public.statements s where s.id = p_statement;
  if kept.id is null or kept.status <> 'draft' or kept.prepared_via <> 'system' or kept.pdf_path is null
     or private.statement_setting(kept.business_id, kept.client_id, 'sending') <> 'automatic'
     or exists (select 1 from public.statement_sends d where d.statement_id = kept.id)
     or not exists (select 1 from public.client_billing_contacts c where c.client_id = kept.client_id and c.active and c.receives_statements)
  then return null; end if;
  return (private.request_statement_rows(kept.business_id, kept.id, null, null, 'system', gen_random_uuid()) ->> 'round')::integer;
end;
$$;

-- Takes the addresses waiting to be sent, each once: a row being sent is not taken again. One left
-- sending over ten minutes (the worker stopped) is failed, never sent again without being asked.
create function public.claim_statement_sends(p_statement uuid, p_limit integer)
returns setof public.statement_sends
language plpgsql
set search_path = ''
as $$
begin
  update public.statement_sends d set status = 'failed', error = 'Not known whether it was sent'
  where d.status = 'sending' and d.sending_at < now() - interval '10 minutes';
  return query
  update public.statement_sends d set status = 'sending', attempts = d.attempts + 1, sending_at = now()
  where d.id in (
    select w.id from public.statement_sends w
    where w.status = 'waiting' and (p_statement is null or w.statement_id = p_statement)
    order by w.created_at limit p_limit
    for update skip locked)
  returning d.*;
end;
$$;

-- Records one address's answer. When the round has none left waiting, the statement is marked
-- sent (all reached) or keeps the failure to show. Answers how the round settled, if it did.
create function public.finish_statement_send(p_send uuid, p_ok boolean, p_error text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  row_sent public.statement_sends;
  open_left integer;
  failed jsonb;
begin
  update public.statement_sends d set status = case when p_ok then 'sent' else 'failed' end,
    error = case when p_ok then null else left(coalesce(p_error, 'not sent'), 500) end,
    sent_at = case when p_ok then now() end
  where d.id = p_send and d.status = 'sending'
  returning * into row_sent;
  if row_sent.id is null then return null; end if;

  select count(*) into open_left from public.statement_sends d where d.statement_id = row_sent.statement_id and d.round = row_sent.round and d.status in ('waiting', 'sending');
  if open_left > 0 then return null; end if;

  select jsonb_agg(d.email order by d.email) into failed from public.statement_sends d
  where d.statement_id = row_sent.statement_id and d.round = row_sent.round and d.status = 'failed';
  update public.statements s set
    status = case when failed is null then 'sent' else s.status end,
    sent_at = case when failed is null then coalesce(s.sent_at, now()) else s.sent_at end,
    sent_by = case when failed is null and s.sent_by is null then row_sent.requested_by else s.sent_by end,
    sent_to = case when failed is null then
      (select array_agg(distinct e order by e) from (select unnest(s.sent_to) e union select d.email from public.statement_sends d where d.statement_id = s.id and d.round = row_sent.round and not d.copy) x)
      else s.sent_to end,
    send_result = jsonb_build_object('round', row_sent.round, 'failed', failed, 'at', now())
  where s.id = row_sent.statement_id;
  return jsonb_build_object('statement', row_sent.statement_id, 'business', row_sent.business_id, 'round', row_sent.round, 'sent', failed is null,
    'via', row_sent.requested_via, 'request', row_sent.request_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- The clock: on the statement day, from 06:00 where the business is, once
-- ---------------------------------------------------------------------------

create function private.prepare_due_statements()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  due record;
  client record;
  place record;
  made integer := 0;
begin
  for due in
    select b.id, (now() at time zone b.time_zone)::date as today
    from public.businesses b join public.business_settings s on s.business_id = b.id
    where coalesce(s.payments -> 'statements' ->> 'day', '1') ~ '^[0-9]+$'
      and extract(day from (now() at time zone b.time_zone))::integer = (coalesce(s.payments -> 'statements' ->> 'day', '1'))::integer
      and (now() at time zone b.time_zone)::time >= time '06:00'
      and not exists (select 1 from public.statement_runs r where r.business_id = b.id and r.day = (now() at time zone b.time_zone)::date)
  loop
    insert into public.statement_runs (business_id, day) values (due.id, due.today) on conflict do nothing;
    if not found then continue; end if;
    for client in
      select c.id from public.clients c
      where c.business_id = due.id
        and exists (select 1 from public.client_billing_contacts k where k.client_id = c.id and k.active and k.receives_statements)
    loop
      if private.statement_setting(due.id, client.id, 'grouping') = 'location' then
        for place in select l.id from public.locations l where l.client_id = client.id and l.business_id = due.id loop
          if not exists (select 1 from public.statements s where s.business_id = due.id and s.client_id = client.id and s.location_id = place.id and s.as_of = due.today and s.status <> 'canceled')
             and private.prepare_statement_rows(due.id, client.id, place.id, due.today, null, 'system', gen_random_uuid(), null) is not null
          then made := made + 1; end if;
        end loop;
      elsif not exists (select 1 from public.statements s where s.business_id = due.id and s.client_id = client.id and s.location_id is null and s.as_of = due.today and s.status <> 'canceled')
         and private.prepare_statement_rows(due.id, client.id, null, due.today, null, 'system', gen_random_uuid(), null) is not null
      then made := made + 1; end if;
    end loop;
  end loop;
  return made;
end;
$$;

-- Wakes the statement worker when there is something for it: files to build, addresses to send to.
create function private.wake_statement_worker()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  address text;
  secret text;
begin
  if not exists (select 1 from public.statements s where s.status = 'draft' and s.pdf_path is null and s.files_error is null)
     and not exists (select 1 from public.statement_sends d where d.status = 'waiting')
     and not exists (select 1 from public.statements s where s.status = 'draft' and s.prepared_via = 'system' and s.pdf_path is not null
       and not exists (select 1 from public.statement_sends d where d.statement_id = s.id)
       and private.statement_setting(s.business_id, s.client_id, 'sending') = 'automatic')
  then return; end if;
  select decrypted_secret into address from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'invoice_worker';
  if address is null or secret is null then return; end if;
  perform net.http_post(
    url := address || '/functions/v1/statements',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 50000);
end;
$$;

select cron.schedule('prepare-statements', '*/10 * * * *', 'select private.prepare_due_statements()');
select cron.schedule('send-statements', '* * * * *', 'select private.wake_statement_worker()');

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

-- Notices about statements, told to the office in the app.
select private.rewrite_function('private', 'notification_event_ok',
  $old$    'signed_for_you'
  )$old$,
  $new$    'signed_for_you',
    'statements_ready', 'statements_sent', 'statement_failed'
  )$new$);
drop function private.rewrite_function(text, text, text, text);

-- ---------------------------------------------------------------------------
-- Grants: written by the server only
-- ---------------------------------------------------------------------------

revoke execute on function
  private.statement_setting(uuid, uuid, text),
  private.prepare_statement_rows(uuid, uuid, uuid, date, uuid, text, uuid, uuid),
  private.request_statement_rows(uuid, uuid, text[], uuid, text, uuid),
  private.prepare_due_statements(), private.wake_statement_worker(),
  public.prepare_statement(uuid, text, uuid, uuid, uuid, date, uuid, uuid),
  public.cancel_statement(uuid, text, uuid, uuid, text),
  public.keep_statement_files(uuid, text, text, text),
  public.request_statement_send(uuid, text, uuid, uuid, text[], uuid),
  public.send_statement_automatically(uuid),
  public.claim_statement_sends(uuid, integer),
  public.finish_statement_send(uuid, boolean, text)
from public, anon, authenticated;
grant execute on function
  private.statement_setting(uuid, uuid, text),
  private.prepare_statement_rows(uuid, uuid, uuid, date, uuid, text, uuid, uuid),
  private.request_statement_rows(uuid, uuid, text[], uuid, text, uuid),
  public.prepare_statement(uuid, text, uuid, uuid, uuid, date, uuid, uuid),
  public.cancel_statement(uuid, text, uuid, uuid, text),
  public.keep_statement_files(uuid, text, text, text),
  public.request_statement_send(uuid, text, uuid, uuid, text[], uuid),
  public.send_statement_automatically(uuid),
  public.claim_statement_sends(uuid, integer),
  public.finish_statement_send(uuid, boolean, text)
to service_role;
