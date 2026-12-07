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
- Each order it pays shows it in its history: **Payment** with what the invoice still owes, or **Paid in full**, its share of the payment, who recorded it, and the payment to open. The customer sees it too where the business shows them balances, without who and without the check number.
- With **Receipts** on, the client's billing contacts get a receipt about two minutes later, once Undo has passed (see [Payment settings](payments-setup.md)).
- The audit log records who recorded it, through which app, and the invoices it paid.

## Steps on screen

### English

1. Open the invoiced order. On a phone, tap **Actions**, then **Payment**. On a desk, tap **Record payment** under **Payment**.
   Or, for a check that answers a statement: open **Payments**, tap **Record payment** and choose the client. Under **Statement it pays**, the latest statement sent is chosen and its invoices still owed are ticked; choose another, or **None** for the client's owed invoices, oldest first. On a statement's page, **Record payment** is under **Actions**.
2. This order's invoice comes first, ticked. The client's other invoices that still owe are folded under **Other invoices owed**: open it and tick those the payment also covers. From **Payments**, all of them are listed, oldest first. The amount follows what is ticked until you type one.
3. Type the **Amount**, the day it was **Received**, the **Method** and the **Check number** (or **Reference**).
4. Each ticked invoice says **Paid in full** or **Pays** an amount. If it is short, the app says which invoice stays partly paid. If it is over, it says how much becomes credit.
5. Tap **Save**. **Payment recorded** appears with **Undo** for a short while.

### Español

1. Abra el pedido facturado. En el teléfono, toque **Acciones** y luego **Pago**. En el escritorio, toque **Registrar pago** debajo de **Pago**.
   O, para un cheque que responde a un estado de cuenta: abra **Pagos**, toque **Registrar pago** y elija el cliente. En **Estado de cuenta que paga** viene elegido el último enviado, con sus facturas que aún deben marcadas; elija otro, o **Ninguno** para las facturas que el cliente debe, de la más antigua a la más reciente. En la página de un estado de cuenta, **Registrar pago** está en **Acciones**.
2. La factura de este pedido aparece primero, marcada. Las demás facturas pendientes del cliente quedan plegadas en **Otras facturas pendientes**: ábralas y marque las que también cubre el pago. Desde **Pagos**, aparecen todas, de la más antigua a la más reciente. El monto sigue lo marcado hasta que usted escriba uno.
3. Escriba el **Monto**, el día **Recibido**, la **Forma** y el **Número de cheque** (o la **Referencia**).
4. Cada factura marcada dice **Pagada completa** o **Paga** un monto. Si falta dinero, la app dice qué factura queda con pago parcial. Si sobra, dice cuánto queda a favor.
5. Toque **Guardar**. Aparece **Pago registrado** con **Deshacer** por un momento.

## Tool for agents

### `record_payment` (write)

- **Told to the model:** "Records money a client paid: amount, day received, method and reference (the check number), optionally against a statement or chosen invoices. It pays the oldest invoices first and keeps any extra as the client's credit. Amounts, what each invoice owes and the client come from the database, never from you. Show the person the payment and the invoices it will pay, and record it only once they confirm."
- **Input:** `{ clientId, amountCents, receivedOn, method, reference?, note?, statementId?, invoiceIds?, requestId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `recordPayment` (function `payments`), checked again in `public.record_payment`.
