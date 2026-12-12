-- The office's reasons: its staff read them through row-level security (customers find no row);
-- this project grants nothing on a new table by itself.
grant select on public.order_office_reasons, public.invoice_void_reasons to authenticated;
grant all on public.order_office_reasons, public.invoice_void_reasons to service_role;
