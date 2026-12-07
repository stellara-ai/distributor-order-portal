# Set the opening balance

## What it does

Gives the app its starting point before the first statement: invoices from before the app that were already paid are marked paid, so they are never asked for again. Those still owed are named and stay owed.

## Who may

Whoever keeps payments (`payments.manage`). By default, **Administrator** and **Billing**.

## Rules

- A date is chosen, no later than today. Every issued invoice dated before it is settled, except those named as still owed.
- Invoices are named by number, unticked one by one or pasted as a list. Numbers that match no invoice before the date are listed back, so none is missed.
- Each client gets one payment of the kind **Opening balance**, for the total it settles, applied to those invoices.
- It is set once. Setting it again with the same request changes nothing; any other attempt is refused.
- A mistake is corrected by reversing that client's Opening balance payment, or moving one invoice off it (see [Reverse a payment](reverse-a-payment.md)).
- No statement is sent, by hand or on its own, until it is set. The Payments screen says so until then.

## What follows

- The invoices settled show Paid; those named stay owed, and the clients' balances show only what is really owed.
- The business records the date it was set, how many payments and how much. The audit log records it.

## Steps on screen

### English

1. Open **Business**, then **Payments**, then **Opening balance**: **Set it**. (On the **Payments** screen, the notice at the top leads there too.)
2. Under **Paid before**, choose the day. Every invoice dated before it is listed by client, ticked as **Paid**.
3. Untick each invoice still owed. To untick many at once, paste their numbers under **Still owed**. Any number not found is listed in red under the box.
4. Check the line above the list: how many invoices are marked paid, and how much.
5. Tap **Set opening balance**, read the question, and tap **Set opening balance** again. **Not yet** leaves it unset.
6. The page then says **Set as of** the day, with how many payments and how much.

### Español

1. Abra **Negocio**, luego **Pagos**, luego **Saldo inicial**: **Fijar**. (En la pantalla **Pagos**, el aviso de arriba también lleva allí.)
2. En **Pagadas antes del**, elija el día. Toda factura con fecha anterior aparece por cliente, marcada **Pagado**.
3. Desmarque cada factura aún adeudada. Para desmarcar muchas a la vez, pegue sus números en **Aún adeudadas**. Los números no encontrados aparecen en rojo bajo el cuadro.
4. Revise la línea sobre la lista: cuántas facturas se marcan pagadas y por cuánto.
5. Toque **Fijar saldo inicial**, lea la pregunta y toque **Fijar saldo inicial** otra vez. **Todavía no** lo deja sin fijar.
6. La página dice entonces **Fijado al** día, con cuántos pagos y por cuánto.

## Tool for agents

### `opening_balance` (read)

- **Told to the model:** "Says whether the business has set its opening balance, and if so the day, when, how many payments and how much. Statements are not sent until it is set."
- **Input:** `{}`.
- **Permission:** `payments.manage`.
- **Use case:** `openingBalance` (function `payments`).

### `preview_opening_balance` (read)

- **Told to the model:** "Lists every invoice dated before the given day that still owes something, by client, with what one Opening balance payment per client would settle, leaving out the invoice numbers given as still owed. Read back the numbers not found. Changes nothing."
- **Input:** `{ asOf, open?: [invoice numbers still owed] }`.
- **Permission:** `payments.manage`.
- **Use case:** `previewOpeningBalance` (function `payments`).

### `set_opening_balance` (write)

- **Told to the model:** "Sets the business's opening balance, once: every invoice dated before the given day is marked paid before the app, except the invoice numbers given as still owed. Preview it first, read back the numbers not found, say how many invoices and how much each client will have settled, and set it only once the person confirms."
- **Input:** `{ asOf, open: [invoice numbers still owed], requestId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `setOpeningBalance` (function `payments`), checked again in `public.set_opening_balance`.
