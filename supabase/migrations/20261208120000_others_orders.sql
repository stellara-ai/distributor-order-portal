-- "Orders others place" (owner, 2026-12-08): a customer at a location that tells only whoever
-- ordered may still ask to hear of their colleagues' orders there, on the same channels as their
-- own. Off for everyone at first; each person turns it on for themselves.
alter table public.memberships add column told_of_others_orders boolean not null default false;

comment on column public.memberships.told_of_others_orders is
  'A customer hears of orders others place at their locations that tell only whoever ordered. Set by the person through set_others_orders.';

-- A person's own answer. Only their own membership in the business, and only one of a client's people.
create function public.set_others_orders(p_user uuid, p_business uuid, p_value boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  mine uuid;
begin
  if p_value is null then raise exception 'invalid' using errcode = 'P0001'; end if;
  select m.id into mine from public.memberships m
  where m.user_id = p_user and m.business_id = p_business and m.client_id is not null and m.removed_at is null;
  if mine is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.memberships set told_of_others_orders = p_value where id = mine;
end;
$$;
revoke all on function public.set_others_orders(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_others_orders(uuid, uuid, boolean) to service_role;
