# Record a payment

## What it does

Records money received from a client once: the amount, the day it came, how it came (check, bank transfer, Zelle, cash, card, other) and its reference, such as the check number. The money is put against the client's invoices, and what is left over stays as credit on the client.

## Who may

Whoever keeps payments (`payments.manage`). By default, **Administrator** and **Billing**.

## Rules

- Amounts are whole cents above zero. The day received cannot be later than today, where the business is.
- Only the methods the business takes are offered (by default check, bank transfer, Zelle and cash).
- A payment pays only invoices of its own client, at any of its locations.
- Against the invoices chosen, the oldest is paid first; a short payment leaves the newest partly paid. With none chosen, the client's owed invoices are paid oldest first.
- No invoice is ever paid past what it owes. If one was paid by someone else meanwhile, the payment is refused and nothing is recorded; read the invoices again.
- What is over stays as credit on the client, to apply later.
- Recording the same payment twice (a retry) records it once.
- A payment is never changed or deleted. A mistake is undone by reversing it (see [Reverse a payment](reverse-a-payment.md)).

## What follows

- Each invoice it pays shows Paid or Partly paid, and the client's balance falls.
- The audit log records who recorded it, through which app, and the invoices it paid.

## Steps on screen

The Record payment sheet comes with the next step of the build (P.2). These steps are written then, with the screen's exact words, in English and Spanish.

### English

Not on screen yet.

### Español

Aún no está en pantalla.

## Tool for agents

### `record_payment` (write)

- **Told to the model:** "Records money a client paid: amount, day received, method and reference (the check number), optionally against a statement or chosen invoices. It pays the oldest invoices first and keeps any extra as the client's credit. Amounts, what each invoice owes and the client come from the database, never from you. Show the person the payment and the invoices it will pay, and record it only once they confirm."
- **Input:** `{ clientId, amountCents, receivedOn, method, reference?, note?, statementId?, invoiceIds?, requestId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `recordPayment` (function `payments`), checked again in `public.record_payment`.
