# Billing contacts

## What it does

Keeps who gets a client's money email: its monthly statement and a receipt when a payment is recorded. A client may have several (an accounts-payable inbox and a person), each getting statements, receipts, both or neither.

## Who may

Whoever keeps clients (`clients.manage`) or payments (`payments.manage`). By default, **Administrator** and **Billing**.

## Rules

- The list is saved whole: a contact left out is removed (kept on record as inactive).
- Each needs an email; a name is optional. The same email only once per client.
- At most 20 per client.
- If someone else changed the list meanwhile, nothing is saved and the screen says to look again.

## What follows

- Statements and receipts go to the contacts that get them, once the business sends them.
- The audit log records the list before and after.

## Steps on screen

### English

1. Open **Payments** and tap the client under **Owed**, then **Billing setup**. Or open **Business**, then **Clients**, and tap the client.
2. Under **Billing contacts**, tap **Add contact**, or a contact to change it.
3. Type the **Email** and, if wanted, the **Name**; turn **Statements** and **Receipts** on or off.
4. Tap **Save contact**. To take one off, open it and tap **Remove contact**.

### Español

1. Abra **Pagos** y toque el cliente en **Por cobrar**, luego **Cobro**. O abra **Negocio**, luego **Clientes**, y toque el cliente.
2. En **Contactos de cobro**, toque **Agregar contacto**, o un contacto para cambiarlo.
3. Escriba el **Correo** y, si quiere, el **Nombre**; active o desactive **Estados de cuenta** y **Recibos**.
4. Toque **Guardar contacto**. Para quitar uno, ábralo y toque **Quitar contacto**.

## Tool for agents

### `save_billing_contacts` (write)

- **Told to the model:** "Saves a client's billing contacts as the whole list: each with an email, an optional name, and whether it gets statements and receipts (both yes unless said). A contact left out is removed; keep each existing one's id. Read the list first with client_balance, say the change, and save it only once the person confirms."
- **Input:** `{ clientId, contacts: [{ id?, name?, email, receivesStatements?, receivesReceipts? }] }`.
- **Permission:** `clients.manage` or `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `saveBillingContacts` (function `payments`), checked again in `public.save_billing_contacts`.
