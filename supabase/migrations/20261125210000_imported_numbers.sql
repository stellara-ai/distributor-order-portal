-- Past invoices keep the number on the paper, which may carry a suffix written by hand
-- ("303061-2", "303072-B") where the earlier system gave a number twice. New ones never do.
alter table public.invoices drop constraint invoices_number_check;
alter table public.invoices add constraint invoices_number_check check (
  number ~ '^([A-Z0-9]{1,8}-)?[0-9]{1,15}$' or (imported and number ~ '^[0-9]{1,15}-[0-9A-Z]{1,3}$')
);
alter table public.orders drop constraint orders_reference_check;
alter table public.orders add constraint orders_reference_check check (
  reference ~ '^[0-9]{1,12}$' or (source = 'import' and reference ~ '^[0-9]{1,12}-[0-9A-Z]{1,3}$')
);
