-- A statement's files are built in steps (payments-spec.md, section 8): a large statement (LAMO's
-- hospital group: 263 invoices, most imported and drawn on the spot) is more than one request of the
-- worker can build. Each step draws a batch of invoices, then the last puts the PDF together; the
-- worker wakes itself again between steps. A build that makes no progress three times running (a
-- step the function's limits cut short records nothing) is marked failed, so the clock stops.

alter table public.statements add column files_tries smallint not null default 0;

-- A step begins: counts the tries since the last progress and answers how many.
create function public.count_statement_files_try(p_statement uuid)
returns integer
language sql
set search_path = ''
as $$
  update public.statements s set files_tries = s.files_tries + 1
  where s.id = p_statement and s.pdf_path is null
  returning s.files_tries
$$;

-- A step drew invoices: the count starts again.
create function public.reset_statement_files_try(p_statement uuid)
returns void
language sql
set search_path = ''
as $$
  update public.statements s set files_tries = 0 where s.id = p_statement
$$;

-- The worker asks to be woken again at once, to take the next step; the clock does the same each minute.
create function public.wake_statement_worker_now()
returns void
language sql
security definer
set search_path = ''
as $$
  select private.wake_statement_worker()
$$;

revoke execute on function
  public.count_statement_files_try(uuid),
  public.reset_statement_files_try(uuid),
  public.wake_statement_worker_now()
from public, anon, authenticated;

grant execute on function
  public.count_statement_files_try(uuid),
  public.reset_statement_files_try(uuid),
  public.wake_statement_worker_now()
to service_role;
