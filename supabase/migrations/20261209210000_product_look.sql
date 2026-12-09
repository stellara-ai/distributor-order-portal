-- List or pictures (owner, 2026-12-09): how products show for a person on a tablet or computer, kept
-- with them so it follows them from device to device. Written by the orders function's setProductLook.
alter table public.memberships
  add column product_look text not null default 'list' check (product_look in ('list', 'pictures'));

comment on column public.memberships.product_look is
  'How products show for this person on a tablet or computer where the Pictures view is on: list or pictures.';

grant select (product_look) on public.memberships to authenticated;
