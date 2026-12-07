# Reasons to cancel an order or void an invoice

## What it does

When the office cancels an order, or voids or revises an invoice, it picks a reason from the business's own list. **Other** is always last, for anything the list does not cover. The business sets both lists and decides whether **Other** must say why.

## Who may

Setting the lists and switches: whoever may change the business's settings. Cancelling an order: whoever may change orders (`orders.edit`). Voiding or revising an invoice: whoever may invoice (`orders.invoice`). By default, **Administrator** and **Billing**.

## Rules

- Each list holds up to 12 reasons of up to 60 characters, each named once. Until the business sets a list, the app's usual reasons are offered: **Out of stock**, **Customer called**, **Duplicate order** to cancel; **Wrong price**, **Wrong quantity**, **Wrong product** to void or revise. A list left empty offers only **Other**.
- **Other** is always offered, last.
- Cancelling: a reason is optional. With **Other must say why** off (the default), **Other** may be left blank. On, **Other** needs words.
- Voiding or revising: a reason is always needed. With **Other must say why** on (the default), **Other** needs words. Off, **Other** alone is enough, and the invoice's history says **Other**.
- The server checks these rules again, whoever asks.

## What follows

- A cancel reason is told to the customer, as before. A void or revise reason is kept in the invoice's history.
- Changing a list or a switch changes only what is offered from then on. Reasons already given stay as they were.

## Steps on screen

### English

1. To set it up: open **Business** from your profile menu. Reasons to cancel are under **Orders**, reasons to void or revise under **Invoices**. Type a reason and tap **Add**, or tap the cross beside one to remove it. Under each list, turn **Other must say why** on or off.
2. To cancel an order: open the order, tap **Actions**, then **Cancel order**. Tap a reason, or **Other** and type why in **Say why**. Tap **Cancel order**.
3. To void or revise an invoice: open the order, tap **Actions**, then **Void invoice** or **Revise invoice**. Tap a reason, or **Other** and type why. Confirm.

### Español

1. Para configurarlo: abra **Negocio** desde su menú de perfil. Los motivos para cancelar están en **Pedidos**, los motivos para anular o revisar en **Facturas**. Escriba un motivo y toque **Agregar**, o toque la cruz junto a uno para quitarlo. Debajo de cada lista, active o desactive **Otro debe decir el motivo**.
2. Para cancelar un pedido: abra el pedido, toque **Acciones** y luego **Cancelar pedido**. Toque un motivo, u **Otro** y escriba el motivo en **Diga por qué**. Toque **Cancelar pedido**.
3. Para anular o revisar una factura: abra el pedido, toque **Acciones** y luego **Anular factura** o **Revisar factura**. Toque un motivo, u **Otro** y escriba el motivo. Confirme.

## Tool for agents

### `cancel_order_by_business` (write)

- **Told to the model:** "Cancels an order for the business. Give one of the business's cancel reasons as `reason`, or set `other: true` with the person's words in `reason`. A reason is optional unless the business asks Other to say why. The customer is told the reason. Ask the person to confirm first."
- **Input:** `{ reference, revision, reason?, other? }`.
- **Permission:** `orders.edit`.
- **Confirmation:** the person confirms.
- **Use case:** `cancelOrderByBusiness` (function `orders`).

### `correct_invoice` (write)

- **Told to the model:** "Voids or revises an issued invoice, sending its order back to be invoiced. A reason is required: one of the business's correction reasons, or `other: true` with the person's words. Other may be given without words only if the business allows it. Ask the person to confirm first."
- **Input:** `{ reference, revision, reason, other?, method?, cancel? }`.
- **Permission:** `orders.invoice`.
- **Confirmation:** the person confirms.
- **Use case:** `correctInvoice` (function `orders`).

The lists and switches are settings `reasons.cancel`, `reasons.cancelOtherWords`, `reasons.correction` and `reasons.correctionOtherWords`, changed through `changeSettings` (function `settings`).
