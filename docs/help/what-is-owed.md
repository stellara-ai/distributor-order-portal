# See what is owed

## What it does

Lists the issued invoices that still owe something, oldest first: each with its client and location, its date and due date, its total, what was paid, what it still owes and how many days it is overdue. For one client, it also gives the client's credit.

## Who may

Whoever may open the office (`office.open`). By default, **Administrator** and **Billing**.

## Rules

- What an invoice owes is always the database's: its total, less credit memos, less payments applied. A voided invoice owes nothing and is not listed.
- The due date is the invoice date plus the client's terms, else the business's (30 days by default). Overdue days count where the business is.
- It can be narrowed to one client, one location, or overdue only.

## What follows

Nothing changes: it only reads.

## Steps on screen

On **Orders**, open **Filters**, then **More filters**, and under **Payment** tap **Unpaid**, **Partly paid** or **Overdue**; or open the **Unpaid** view. Each invoiced order shows what it owes.

En **Pedidos**, abra **Filtros**, luego **Más filtros**, y en **Pago** toque **Sin pagar**, **Pago parcial** o **Vencida**; o abra la vista **Sin pagar**. Cada pedido facturado muestra lo que debe.

## Tool for agents

### `list_owed_invoices` (read)

- **Told to the model:** "Lists invoices that still owe money, oldest first, with client, location, due date, amount owed and days overdue; for one client, its credit too; and the payment methods the business takes. Use it to answer what a client owes or what is overdue, and before recording a payment, whose method must be one of those. Amounts are the database's; do not compute them yourself."
- **Input:** `{ clientId?, locationId?, overdueOnly? }`.
- **Permission:** `office.open`.
- **Confirmation:** none (it only reads).
- **Use case:** `listOwedInvoices` (function `payments`), read through row-level security.
