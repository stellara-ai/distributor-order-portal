# Find a payment

## What it does

Finds recorded payments: one by its id, those that paid an invoice, a client's, or by reference (the check number). Each shows its amount, day, method, reference, who recorded it, each invoice it paid, the credit it leaves, and whether it was reversed and why. Newest first.

## Who may

Whoever may open the office (`office.open`). By default, **Administrator** and **Billing**.

## Rules

- A reversed payment is still listed, marked reversed, with its reason; it counts for nothing.
- What each invoice got is shown twice: what was applied, and what still counts after any reversal or move.
- 50 at most unless more are asked (up to 200).

## What follows

Nothing changes: it only reads.

## Steps on screen

Open an invoiced order: under its invoice, each payment that paid it is listed. Tap one to open its page.

Abra un pedido facturado: debajo de su factura aparece cada pago que la pagó. Toque uno para abrir su página.

## Tool for agents

### `find_payments` (read)

- **Told to the model:** "Finds recorded payments by id, by invoice, by client or by reference (the check number), newest first, with the invoices each paid and the credit it leaves. Use it to find the payment to reverse or move, or to answer whether a check was recorded."
- **Input:** `{ paymentId?, invoiceId?, clientId?, reference?, limit? }`.
- **Permission:** `office.open`.
- **Confirmation:** none (it only reads).
- **Use case:** `findPayments` (function `payments`), read through row-level security.
