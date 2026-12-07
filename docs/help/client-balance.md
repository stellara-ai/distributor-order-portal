# See a client's balance and the aging report

## What it does

Shows what a client owes, how much of it is overdue, its credit, and what is owed split by age: not yet due, 1–30, 31–60, 61–90 and over 90 days late; each location's share; its payment terms; and its billing contacts. The aging report gives the same figures for every client that owes or holds credit, overdue first, with the totals.

## Who may

Whoever may open the office (`office.open`). The client's page is under **Business → Clients**, for whoever keeps clients (`clients.manage`).

## Rules

- Every figure is the database's (`client_balances`, built on what each invoice still owes). Nothing is worked out on the screen.
- An invoice is late from the day after its due date: its date plus the client's terms, else the business's. Days count where the business is.
- A voided invoice owes nothing and is not counted.
- Credit is the client's, not one location's.

## What follows

Nothing changes: it only reads.

## Steps on screen

### English

1. Open **Business**, then **Clients**, and tap the client.
2. Under **Payments**: what it owes, what is overdue and its credit; **By age**; and **By location** when more than one of its locations owes.

### Español

1. Abra **Negocio**, luego **Clientes**, y toque el cliente.
2. En **Pagos**: lo que debe, lo vencido y su saldo a favor; **Por antigüedad**; y **Por local** cuando debe más de uno de sus locales.

## Tool for agents

### `client_balance` (read)

- **Told to the model:** "Gives one client's balance: owed, overdue, credit, aging (not due, 1–30, 31–60, 61–90, over 90 days late), each location's share, its payment terms in force (its own or the business's) and its billing contacts. Amounts are the database's in cents; do not compute them yourself. Read it before changing the billing contacts, which are saved as a whole list."
- **Input:** `{ clientId }`.
- **Permission:** `office.open`.
- **Confirmation:** none (it only reads).
- **Use case:** `clientBalance` (function `payments`), read through row-level security.

### `aging_report` (read)

- **Told to the model:** "Lists every client that owes or holds credit, most overdue first, with owed, overdue, credit and aging, and the totals. Use it to answer who owes the most, who is late, or what the business is owed in all."
- **Input:** `{ overdueOnly? }`.
- **Permission:** `office.open`.
- **Confirmation:** none (it only reads).
- **Use case:** `agingReport` (function `payments`), read through row-level security.
