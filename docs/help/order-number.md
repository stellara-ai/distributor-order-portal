# Set the next order number

## What it does

Sets the number the business's next order takes. Each order after it counts up by one. Useful to carry on from the numbers of a system used before.

## Who may

Whoever may change the business's settings (`settings.manage`). By default, **Administrator**.

## Rules

- A whole number from 1 to 999,999,999.
- It never goes back over a number already used: it must be higher than every order number the business has. Otherwise it is refused and nothing changes, so no two orders share a number.
- The screen asks before saving it, and an agent must have the person confirm.
- Invoice numbers are separate: they are set under **Invoices**.

## What follows

- The next order placed, by a customer or by the office, takes this number. Orders already placed keep theirs.
- The change is kept in the audit log with the number before it.

## Steps on screen

### English

1. Open **Business** from your profile menu, then **Orders**.
2. In **Next order number**, type the number and press Enter.
3. Check the change and tap **Save**. If the number was already used, choose a higher one.

### Español

1. Abra **Negocio** desde su menú de perfil, luego **Pedidos**.
2. En **Próximo número de pedido**, escriba el número y pulse Intro.
3. Revise el cambio y toque **Guardar**. Si el número ya se usó, elija uno mayor.

## Tool for agents

### `change_settings` (write), setting `orders.nextNumber`

- **Told to the model:** "Sets the number the business's next order takes. It must be higher than every order number already used; the server refuses it otherwise (`number_used`). Show the person the number before and after, and save only once they confirm."
- **Input:** `{ changes: [{ key: "orders.nextNumber", value }], confirmed }`; `confirmed: true` only after the person agrees, otherwise the answer is `needs_confirmation`.
- **Permission:** `settings.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `changeSettings` (function `settings`), checked again in `public.save_business_settings`.
