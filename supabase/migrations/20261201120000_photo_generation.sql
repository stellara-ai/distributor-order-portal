-- Generating product photos (decided 2026-11-30): the office presses "Generate photo", the server
-- asks the business's photo generator (a Votel workflow, from the Stellara agency template), and
-- about two minutes later the generator calls back with the photo. Nobody waits: the product shows
-- "Generating…", the photo appears when it arrives, and the person who asked is notified. A product
-- without a photo takes the new one at once (with Undo); one that has a photo keeps it until
-- someone presses Keep. A request not answered within 5 minutes fails, and says so.
--
--   - `private.photo_generators`: where each business's generator is (set by Stellara, never on
--     a screen; read only by the server).
--   - `product_photo_requests`: one row per press, read by whoever keeps products, live.
--   - The callback is trusted only for a request id the server issued: unguessable, still
--     waiting, used once. So no secret has to be copied into each business's Votel account.

create table private.photo_generators (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  endpoint text not null check (endpoint like 'https://%' and char_length(endpoint) <= 500),
  token text check (char_length(token) <= 200),
  updated_at timestamptz not null default now()
);

create table public.product_photo_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  product_id uuid not null,
  requested_by uuid not null references public.memberships (id) on delete restrict,
  -- waiting: asked; applied: taken at once by a product without a photo (Undo puts it back);
  -- ready: waits for Keep or Discard; kept, discarded, undone: answered; failed: none came.
  status text not null default 'waiting' check (status in ('waiting', 'applied', 'ready', 'kept', 'discarded', 'undone', 'failed')),
  -- The generated photo's two sizes once it came, and what the product had when it was applied.
  photo jsonb check (photo is null or (photo ? 'large' and photo ? 'thumb')),
  previous jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  -- A failure the person has been told of.
  told_at timestamptz,
  foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade
);
-- Pressing Generate again while one is on its way starts nothing new.
create unique index product_photo_requests_one_waiting on public.product_photo_requests (product_id) where status = 'waiting';
create index product_photo_requests_business on public.product_photo_requests (business_id, created_at desc);

alter table public.product_photo_requests enable row level security;
grant select on public.product_photo_requests to authenticated;
grant select, insert, update on public.product_photo_requests to service_role;
create policy "Whoever keeps products reads the photo requests" on public.product_photo_requests for select to authenticated
using (business_id in (select private.businesses_where('products.manage')));
alter publication supabase_realtime add table public.product_photo_requests;

-- The business's generator, for the server.
create function public.photo_generator(p_business uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('endpoint', g.endpoint, 'token', g.token) from private.photo_generators g where g.business_id = p_business
$$;

-- Requests not answered within 5 minutes fail; gives how many.
create function private.expire_photo_requests()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  expired integer;
begin
  update public.product_photo_requests r set status = 'failed', finished_at = now()
  where r.status = 'waiting' and r.created_at < now() - interval '5 minutes';
  get diagnostics expired = row_count;
  return expired;
end;
$$;

-- Asks for a photo of the product; one already on its way is given back instead.
create function public.request_product_photo(p_user uuid, p_via text, p_business uuid, p_product uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'products.manage');
  found uuid;
begin
  perform private.expire_photo_requests();
  if not exists (select 1 from public.products p where p.id = p_product and p.business_id = p_business) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if public.photo_generator(p_business) is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select r.id into found from public.product_photo_requests r where r.product_id = p_product and r.status = 'waiting';
  if found is not null then return jsonb_build_object('id', found, 'started', false); end if;
  insert into public.product_photo_requests (business_id, product_id, requested_by) values (p_business, p_product, who) returning id into found;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'request_product_photo', 'product', p_product, jsonb_build_object('request', found));
  return jsonb_build_object('id', found, 'started', true);
end;
$$;

-- A request that cannot be met fails now. One the screen already reports is marked told; one that
-- failed in the background (the photo could not be kept) is left for the worker to tell.
create function public.fail_product_photo(p_request uuid, p_told boolean)
returns void
language sql
set search_path = ''
as $$
  update public.product_photo_requests r set status = 'failed', finished_at = now(), told_at = case when p_told then now() end
  where r.id = p_request and r.status = 'waiting'
$$;

-- The generated photo arrived, in its two sizes: a product without a photo takes it at once.
create function public.finish_product_photo(p_request uuid, p_large text, p_thumb text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  asked public.product_photo_requests;
  had public.products;
  outcome text;
begin
  select * into asked from public.product_photo_requests r where r.id = p_request for update;
  if not found or asked.status <> 'waiting' or asked.created_at < now() - interval '5 minutes' then
    raise exception 'closed' using errcode = 'P0001';
  end if;
  if split_part(p_large, '/', 1) <> asked.business_id::text or split_part(p_thumb, '/', 1) <> asked.business_id::text then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  select * into had from public.products p where p.id = asked.product_id for update;
  if had.photo_path is null then
    update public.products p set photo_path = p_large, thumb_path = p_thumb where p.id = asked.product_id;
    outcome := 'applied';
  else
    outcome := 'ready';
  end if;
  update public.product_photo_requests r set status = outcome, photo = jsonb_build_object('large', p_large, 'thumb', p_thumb),
    previous = case when outcome = 'applied' then jsonb_build_object('large', had.photo_path, 'thumb', had.thumb_path) end,
    finished_at = now()
  where r.id = p_request;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (asked.business_id, asked.requested_by, 'generator', 'finish_product_photo', 'product', asked.product_id, jsonb_build_object('request', p_request, 'outcome', outcome));
  return jsonb_build_object('status', outcome, 'business', asked.business_id, 'product', asked.product_id, 'requested_by', asked.requested_by);
end;
$$;

-- Keep a waiting photo, discard it, or undo one applied at once. Gives the files no longer used.
create function public.answer_product_photo(p_user uuid, p_via text, p_business uuid, p_request uuid, p_answer text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  who uuid := private.require(p_user, p_business, 'products.manage');
  asked public.product_photo_requests;
  had public.products;
  unused jsonb;
begin
  select * into asked from public.product_photo_requests r where r.id = p_request and r.business_id = p_business for update;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into had from public.products p where p.id = asked.product_id for update;
  if p_answer = 'keep' and asked.status = 'ready' then
    update public.products p set photo_path = asked.photo ->> 'large', thumb_path = asked.photo ->> 'thumb' where p.id = asked.product_id;
    unused := jsonb_build_array(had.photo_path, had.thumb_path);
    update public.product_photo_requests r set status = 'kept' where r.id = p_request;
  elsif p_answer = 'discard' and asked.status = 'ready' then
    unused := jsonb_build_array(asked.photo ->> 'large', asked.photo ->> 'thumb');
    update public.product_photo_requests r set status = 'discarded' where r.id = p_request;
  elsif p_answer = 'undo' and asked.status = 'applied' and had.photo_path is not distinct from asked.photo ->> 'large' then
    update public.products p set photo_path = asked.previous ->> 'large', thumb_path = asked.previous ->> 'thumb' where p.id = asked.product_id;
    unused := jsonb_build_array(asked.photo ->> 'large', asked.photo ->> 'thumb');
    update public.product_photo_requests r set status = 'undone' where r.id = p_request;
  else
    raise exception 'closed' using errcode = 'P0001';
  end if;
  insert into public.audit_log (business_id, membership_id, via, action, entity, entity_id, details)
  values (p_business, who, p_via, 'answer_product_photo', 'product', asked.product_id, jsonb_build_object('request', p_request, 'answer', p_answer));
  return jsonb_build_object('unused', (select coalesce(jsonb_agg(path), '[]'::jsonb) from jsonb_array_elements_text(unused) as path where path is not null));
end;
$$;

-- Notices of a photo ready or not made go only to the person who asked, in the app.
create or replace function private.notification_event_ok(event text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select event in (
    'order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered',
    'order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed',
    'driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved',
    'photo_ready', 'photo_failed'
  )
$$;

-- Every minute: requests past their 5 minutes fail, and the photo worker tells whoever asked.
create function private.wake_photo_worker()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  address text;
  secret text;
begin
  if private.expire_photo_requests() = 0
    and not exists (select 1 from public.product_photo_requests r where r.status = 'failed' and r.told_at is null) then
    return;
  end if;
  select s.decrypted_secret into address from vault.decrypted_secrets s where s.name = 'project_url';
  select s.decrypted_secret into secret from vault.decrypted_secrets s where s.name = 'invoice_worker';
  if address is null or secret is null then return; end if;
  perform net.http_post(
    url := address || '/functions/v1/photos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', secret),
    body := '{"action": "sweep"}'::jsonb,
    timeout_milliseconds := 50000
  );
end;
$$;
select cron.schedule('expire-photo-requests', '* * * * *', 'select private.wake_photo_worker()');

revoke execute on function
  public.photo_generator(uuid),
  private.expire_photo_requests(),
  public.request_product_photo(uuid, text, uuid, uuid),
  public.fail_product_photo(uuid, boolean),
  public.finish_product_photo(uuid, text, text),
  public.answer_product_photo(uuid, text, uuid, uuid, text),
  private.wake_photo_worker()
from public, anon, authenticated;
grant execute on function
  public.photo_generator(uuid),
  private.expire_photo_requests(),
  public.request_product_photo(uuid, text, uuid, uuid),
  public.fail_product_photo(uuid, boolean),
  public.finish_product_photo(uuid, text, text),
  public.answer_product_photo(uuid, text, uuid, uuid, text)
to service_role;
