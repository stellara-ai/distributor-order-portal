-- Payments P.6 (payments-spec.md, section 10): customers see where their invoices stand, only when the
-- business (or the client's own setting) lets them, off unless set. One location at a time, and only a
-- location the person orders for: never another location's or client's, never a payment's reference.

-- Whether a client's people see their balance: its own setting, else the business's (off).
create function private.customers_see(p_business uuid, p_client uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select (s.payments ->> 'customersSee')::boolean from public.client_settings s
     where s.client_id = p_client and jsonb_typeof(s.payments -> 'customersSee') = 'boolean'),
    (select (s.payments ->> 'customersSee')::boolean from public.business_settings s
     where s.business_id = p_business and jsonb_typeof(s.payments -> 'customersSee') = 'boolean'),
    false)
$$;

-- A location's money as its people may see it: what it owes, what is overdue, and each invoice's
-- standing by its order's number. Null when the person does not order there or may not see it.
create function public.location_money(p_location uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'owedCents', coalesce(sum(i.owed_cents) filter (where i.owed_cents > 0), 0),
    'overdueCents', coalesce(sum(i.owed_cents) filter (where i.owed_cents > 0 and i.days_overdue > 0), 0),
    'invoices', coalesce(jsonb_agg(jsonb_build_object(
      'reference', o.reference, 'status', i.status, 'owedCents', i.owed_cents, 'dueOn', i.due_on, 'daysOverdue', i.days_overdue)
      order by i.date, i.number) filter (where i.id is not null), '[]'::jsonb))
  from public.locations l
  left join public.invoice_balances i on i.location_id = l.id
  left join public.orders o on o.id = i.order_id
  where l.id = p_location
    and l.id in (select private.my_locations())
    and private.customers_see(l.business_id, l.client_id)
  having count(l.id) > 0
$$;

revoke execute on function private.customers_see(uuid, uuid), public.location_money(uuid) from public, anon;
revoke execute on function private.customers_see(uuid, uuid) from authenticated;
grant execute on function public.location_money(uuid) to authenticated;
