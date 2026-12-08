# Set up payments

## What it does

Sets how the business is paid: the payment terms (days until an invoice is due), the methods offered when a payment is recorded, and whether billing contacts get a receipt. A client may have its own terms. The statement settings (the day, review or send on its own, what they include, grouping, copies, attachments) and what customers see are kept the same way and appear on the screen with the features they drive.

## Who may

- The business's settings: whoever changes settings (`settings.manage`). By default, **Administrator**.
- A client's own terms: whoever keeps clients (`clients.manage`) or payments (`payments.manage`).

## Rules

- Terms are On receipt, 7, 15, 30, 45 or 60 days; 30 unless set.
- Changing terms moves the due date of every invoice still owed (the business's, or the client's for its own); paid invoices keep theirs. So it asks before saving.
- At least one method stays on. Check, Bank transfer, Zelle and Cash are on unless set.
- A client's own terms win over the business's; **Default** puts the business's back.
- **Customers see balances**: each location's people see what it owes and how much is overdue at the top of **Your orders**, and each invoice shows **Paid**, **Due** with its date, or **Overdue since** its date, with what is still owed when part was paid. Only their own location's, never another location's or client's, and never a payment's check number. No until changed. A client may differ (`customersSee`). Whether each payment shows on their order page is set in [notifications-and-events.md](notifications-and-events.md).
- **Receipts** are on unless turned off. When a payment is recorded, each of the client's billing contacts who receive receipts gets an email: the amount, the day, the method and check number, the invoices it paid, any credit kept and what is still owed. It goes about two minutes later, after the office's Undo; a payment undone in that time sends nothing. Opening balance payments send none.
- When a payment that was receipted is reversed, the same contacts get a short correction saying why and what is owed again.

## What follows

- Due dates, overdue days and the Unpaid and Overdue filters follow at once.
- The audit log records the change, before and after.

## Steps on screen

### English

1. Open **Business**, then **Payments**.
2. Under **Payment terms**, tap the days; check the change and tap **Save**.
3. Under **Payment methods**, tap each method to offer it or not.
4. Turn **Receipts** and **Balances** on or off.
5. For one client: on **Payments**, the client, then **Billing setup** (or **Business → Clients**, the client), and under **Payment terms** tap its own days, or **Default**; check the change and tap **Save**.

### Español

1. Abra **Negocio**, luego **Pagos**.
2. En **Plazo de pago**, toque los días; revise el cambio y toque **Guardar**.
3. En **Formas de pago**, toque cada forma para ofrecerla o no.
4. Active o desactive **Recibos** y **Saldos**.
5. Para un cliente: en **Pagos**, el cliente, luego **Cobro** (o **Negocio → Clientes**, el cliente), y en **Plazo de pago** toque sus propios días, o **Por defecto**; revise el cambio y toque **Guardar**.

## Tool for agents

### `change_settings` (write), the payment settings

- **Told to the model:** "Changes the business's payment settings: payments.terms (0, 7, 15, 30, 45 or 60 days; moves the due date of invoices still owed, so it needs the person's confirmation), payments.methods (at least one of check, bank_transfer, zelle, cash, card, other), and the statement settings statements.day (1–28 or off), statements.sending (review or automatic; confirmed), statements.includes (owed or month), statements.grouping (client or location), statements.copyTo, statements.attach (pdf or both), payments.receipts, payments.customersSee and accountant.email. Say the change and save it once the person confirms."
- **Input:** `{ changes: [{ key, value }], confirmed? }`.
- **Permission:** `settings.manage`.
- **Confirmation:** the person confirms; terms and automatic sending ask before saving.
- **Use case:** `changeSettings` (function `settings`), checked again in `public.save_business_settings`.

### `save_client_payments` (write)

- **Told to the model:** "Sets one client's own payment settings where they differ from the business's: terms (0, 7, 15, 30, 45 or 60 days, which moves the due dates of its invoices still owed), grouping (client or location), receipts and customersSee. Null puts the business's back; a setting not named stays. Say the change and save it once the person confirms."
- **Input:** `{ clientId, terms?, grouping?, receipts?, customersSee? }`, each a value or null.
- **Permission:** `clients.manage` or `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `saveClientPayments` (function `settings`), checked again in `public.save_client_payments`.
