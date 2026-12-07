# Set the opening balance

## What it does

Gives the app its starting point before the first statement: invoices from before the app that were already paid are marked paid, so they are never asked for again. Those still owed are named and stay owed.

## Who may

Whoever keeps payments (`payments.manage`). By default, **Administrator** and **Billing**.

## Rules

- A date is chosen, no later than today. Every issued invoice dated before it is settled, except those named as still owed.
- Invoices are named by number. Numbers that match no invoice before the date are listed back, so none is missed.
- Each client gets one payment of the kind **Opening balance**, for the total it settles, applied to those invoices.
- Setting it again with the same request changes nothing; an invoice already settled is skipped.
- It is reversible like any payment (see [Reverse a payment](reverse-a-payment.md)).
- Sending a statement needs it to be set first (it comes with statements).

## What follows

- The invoices settled show Paid; those named stay owed, and the clients' balances show only what is really owed.
- The business records the date it was set. The audit log records it.

## Steps on screen

**Business**, **Payments**, **Opening balance** comes with a later step of the build (P.5). These steps are written then, with the screen's exact words, in English and Spanish.

### English

Not on screen yet.

### Español

Aún no está en pantalla.

## Tool for agents

### `set_opening_balance` (write)

- **Told to the model:** "Sets the business's opening balance: every invoice dated before the given day is marked paid before the app, except the invoice numbers given as still owed. Read back the numbers not found. Say how many invoices and how much each client will have settled, and set it only once the person confirms."
- **Input:** `{ asOf, open: [invoice numbers still owed], requestId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `setOpeningBalance` (function `payments`), checked again in `public.set_opening_balance`.
