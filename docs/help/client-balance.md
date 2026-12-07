# See a client's balance and the aging report

## What it does

Shows what a client owes, how much of it is overdue, its credit, and what is owed split by age: not yet due, 1–30, 31–60, 61–90 and over 90 days late; each location's share; its payment terms; and its billing contacts. The aging report gives the same figures for every client that owes or holds credit, overdue first, with the totals.

## Who may

Whoever may open the office (`office.open`). On screen, a client's money is under **Payments**, for whoever keeps payments (`payments.manage`); its page under **Business → Clients**, for whoever keeps clients (`clients.manage`), shows what it owes in one line.

## Rules

- Every figure is the database's (`client_balances`, built on what each invoice still owes). Nothing is worked out on the screen.
- An invoice is late from the day after its due date: its date plus the client's terms, else the business's. Days count where the business is.
- A voided invoice owes nothing and is not counted.
- Credit is the client's, not one location's.

## What follows

Nothing changes: it only reads.

## Steps on screen

### English

1. Open your menu (your initials) and tap **Payments**. Under **Owed**, tap the client (on a computer it opens beside the list).
2. At the top: what it owes, what is overdue and its credit; **By age**; and **By location** when more than one of its locations owes. Tap a location to see its invoices still owed, oldest first.
3. Below: its **Statements** and **Payments**, one or the other; then **Billing setup**, its terms and contacts in one line. Tap it to change them.

### Español

1. Abra su menú (sus iniciales) y toque **Pagos**. En **Por cobrar**, toque el cliente (en una computadora se abre junto a la lista).
2. Arriba: lo que debe, lo vencido y su saldo a favor; **Por antigüedad**; y **Por local** cuando debe más de uno de sus locales. Toque un local para ver sus facturas pendientes, la más antigua primero.
3. Debajo: sus **Estados de cuenta** y **Pagos**, uno u otro; luego **Cobro**, su plazo y sus contactos en una línea. Tóquela para cambiarlos.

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
