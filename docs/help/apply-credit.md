# Apply credit

## What it does

Puts a client's credit (money it paid that is not on any invoice yet) against one of its invoices. Credit comes from a payment that was more than what it paid, a void that returned money, or an application moved off an invoice.

## Who may

Whoever keeps payments (`payments.manage`). By default, **Administrator** and **Billing**.

## Rules

- Only the client's own credit, only to the client's own invoices.
- Without an amount, as much as both allow: the smaller of the credit and what the invoice owes.
- Never more than the credit, never more than the invoice owes.
- The oldest payment's credit is used first.
- Applying the same credit twice (a retry) applies it once.

## What follows

- The invoice shows Paid or Partly paid; the client's credit falls by the same amount.
- The audit log records it.

## Steps on screen

### English

1. Open an invoiced order that still owes, of a client with credit.
2. Under **Payment**, tap **Apply credit** with its amount: as much of the credit as the invoice owes is applied.
3. The invoice's status changes at once.

### Español

1. Abra un pedido facturado que aún debe, de un cliente con saldo a favor.
2. Debajo de **Pago**, toque **Aplicar saldo** con su monto: se aplica tanto saldo como debe la factura.
3. El estado de la factura cambia en seguida.

## Tool for agents

### `apply_credit` (write)

- **Told to the model:** "Applies a client's credit to one of its invoices, as much as both allow unless an amount is given. Credit and what the invoice owes come from the database. Say the invoice and the amount, and apply it only once the person confirms."
- **Input:** `{ clientId, invoiceId, amountCents?, requestId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `applyCredit` (function `payments`), checked again in `public.apply_payment`.
