# Send a statement

## What it does

Asks a client for what it owes. A statement lists every invoice the client still owes as of a day, grouped by location, oldest first, with what each owes; takes off the client's credit; and says what is due and how to pay. It goes by email to the client's billing contacts as one PDF (the summary, then each location's invoices as issued) and, when the business sends it, a spreadsheet with one row per invoice and one per credit memo. Statements are numbered S-1001, S-1002 and so on.

The office prepares one at any time. On the statement day the app prepares one for every client that has a billing contact and owes something, at 6:00 where the business is; it then waits for review, or sends them by itself, as the business chose under **Business → Payments**.

## Who may

Whoever keeps payments (`payments.manage`): by default **Administrator** and **Billing**. Anyone in the office (`office.open`) may read statements.

## Rules

- What a statement lists is frozen when it is prepared. A payment received later does not change it: **Prepare again** replaces a draft (the old one is dropped), and the next statement lists only what is still owed.
- One statement per client (or location) per day: asking again the same day opens the one already prepared. Nothing owed, no statement.
- A statement is the client's (all its locations) or one location's, never invoices picked one by one. When a client owes at more than one location, **Prepare statement** asks which; **Prepare again** keeps the same choice. The client's credit is not taken off a location's statement.
- The business may list every invoice still owed (the usual), or only those dated in the month before.
- Invoices voided since the last statement are listed with what replaced each, so none goes missing unexplained.
- Each credit memo on a listed invoice is its own row under that invoice, its amount taken off: "Credit memo CM-1 · Nov 22 · Short · −$384.00". The invoice's total, less its memos, less what was paid, is what it owes. A memo voided before the statement was prepared is left out; a memo on an invoice already paid off is not listed, its money is in the client's credit.
- A draft may be dropped with a reason. A sent statement never changes; it can be **sent again**, to the same contacts or other addresses.
- Each address is emailed once per send, whatever is retried. If an address fails, the statement stays a draft with the failure shown; **Try again** sends only to the addresses that failed.
- The PDF is attached when it is under 10 MB; larger, the email carries a link to it that opens for about three months. The spreadsheet is always a link.
- Copies go to the business's email, its accountant and office people, as set under **Business → Payments**.

## What follows

- The client's billing contacts get the email from the business's address, replies going to the business.
- A payment recorded against the statement (**Record payment** on it) is listed on the statement.
- The office is told in the app: "Statements ready", "Statements sent", or "Statement not sent".
- The audit log records each statement prepared, dropped and sent, and to whom.

## Steps on screen

### English

1. Open your menu (your initials) and tap **Payments**, then **Statements**. Or, under **Owed**, tap the client to see its own.
2. To prepare one, tap **Actions**, then **Prepare statement**: for the client open, or pick one. When it owes at more than one location, choose **All locations** or one of them.
3. Open the statement: check its invoices by location, and under **Actions** open the **Statement PDF** if you wish.
4. Tap **Send**, then **Send** again to confirm. To replace a draft after a late payment, tap **Actions**, then **Prepare again**; to drop it, **Cancel statement**, and say why.
5. On a sent statement, **Send again** sends it once more, to the contacts you choose or an address you type.

### Español

1. Abra su menú (sus iniciales) y toque **Pagos**, luego **Estados**. O, en **Por cobrar**, toque el cliente para ver los suyos.
2. Para prepararlo, toque **Acciones**, luego **Preparar estado de cuenta**: para el cliente abierto, o elija uno. Si debe en más de un local, elija **Todos los locales** o uno de ellos.
3. Abra el estado de cuenta: revise sus facturas por local y, en **Acciones**, abra el **PDF del estado de cuenta** si quiere.
4. Toque **Enviar**, y **Enviar** otra vez para confirmar. Para reemplazar un borrador tras un pago tardío, toque **Acciones**, luego **Preparar de nuevo**; para descartarlo, **Anular estado de cuenta**, y diga por qué.
5. En uno ya enviado, **Enviar de nuevo** lo envía otra vez, a los contactos que elija o a un correo que escriba.

## Tool for agents

### `prepare_statement` (write)

- **Told to the model:** "Prepares a client's statement (or one location's) as of a day, today unless said: every invoice still owed, frozen, with its files built. Asking again the same day answers the same statement; nothing owed answers no statement. To replace a draft after a late payment, give `replaces` with its id. Say which client first; it is not sent until send_statement."
- **Input:** `{ clientId, locationId?, asOf?, replaces?, requestId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** none needed: nothing leaves the app.
- **Use case:** `prepareStatement` (function `payments`), checked again in `public.prepare_statement`.

### `send_statement` (write)

- **Told to the model:** "Emails a statement to its client's billing contacts who get statements, with the business's copies; after a failure, the same call tries again only the addresses that failed. A sent statement goes again only to the addresses given in `to`. Say the statement's number, the client, what is due and who will receive it, and send only once the person confirms."
- **Input:** `{ statementId, to?, requestId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `sendStatement` (function `payments`), checked again in `public.request_statement_send`.

### `cancel_statement` (write)

- **Told to the model:** "Drops a draft statement, with the reason. A sent one cannot be dropped. Confirm with the person first."
- **Input:** `{ statementId, reason }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `cancelStatement` (function `payments`), checked again in `public.cancel_statement`.

### `list_statements` (read)

- **Told to the model:** "Lists statements, drafts first then the newest: number, client (and location), day, status, what is owed and due, how many invoices, where it was sent, and a failure if sending failed. Filter by client or status."
- **Input:** `{ clientId?, status?, limit? }`.
- **Permission:** `office.open`.
- **Use case:** `listStatements` (function `payments`).

### `get_statement` (read)

- **Told to the model:** "Gives one statement: its invoices by location with what each owed when prepared and the credit memos on each, the totals, links to its PDF and spreadsheet that open for an hour, each address it was sent to, and the payments recorded against it. Amounts are in cents; do not compute them yourself."
- **Input:** `{ statementId }`.
- **Permission:** `office.open`.
- **Use case:** `getStatement` (function `payments`).
