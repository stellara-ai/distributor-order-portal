# Handle an order that needs a look

## What it does

When an invoice is signed with one of the business's own reasons that it marked **Needs a look**, the order gets a **Needs a look** tag for the office. Someone in the office checks it, then marks it **Handled**: the tag goes, and who handled it and when are kept.

## Who may

Seeing the tag and the filter: whoever may open the office (`office.open`). Marking it handled: whoever may change orders (`orders.edit`). By default, **Administrator** and **Billing**.

## Rules

- Each reason in an **Own list** is either **All good** or **Needs a look**. The business chooses one whenever it adds a reason, and can change it later. Reasons from before this choice existed are **All good**.
- Either way the delivery counts as delivered in full. The invoice does not change and no credit follows. Short, damaged or refused lines are still recorded through **Check the items**.
- Only the office sees it. The customer never sees the tag, the filter or **Handled**, and the signed copy names the reason only.
- Marking it handled changes nothing on the order: its lines, status and invoice stay as they are. Marking it again, or an order with nothing to look at, changes nothing.

## What follows

- Until handled, the order shows **Needs a look** in the list and on the order, and **More filters**, **Has**, **Needs a look** finds every such order.
- Once handled, the order shows **Handled by** the person and the time, under the signature. The audit log records it.
- Nobody is notified: the tag and the filter are how the office finds these orders.

## Steps on screen

### English

1. To set it up: open **Business** from your profile menu, then **Signing**. Under **Before signing**, choose **Own list**. Type a reason, choose **All good** or **Needs a look** under it, and tap **Add**. Tap the choice under a reason to change it later.
2. To find the orders: on **Orders**, open **Filters**, then **More filters**, and under **Has** tap **Needs a look**.
3. Open the order. Under the signature, **Needs a look** shows with **Handled**. Check what happened, then tap **Handled**.

### Español

1. Para configurarlo: abra **Negocio** desde su menú de perfil, luego **Firma**. En **Antes de firmar**, elija **Propia**. Escriba un motivo, elija **Todo bien** o **Por atender** debajo y toque **Agregar**. Toque la opción debajo de un motivo para cambiarla después.
2. Para encontrar los pedidos: en **Pedidos**, abra **Filtros**, luego **Más filtros**, y en **Tiene** toque **Por atender**.
3. Abra el pedido. Debajo de la firma aparece **Por atender** con **Atendido**. Revise lo que pasó y toque **Atendido**.

## Tool for agents

### `handle_look` (write)

- **Told to the model:** "Marks an order that was signed with a reason needing a look as handled, after the office has checked it. It changes nothing else on the order. Say which order and ask the person to confirm before marking it."
- **Input:** `{ reference }`, the order's number.
- **Permission:** `orders.edit`.
- **Confirmation:** the person confirms.
- **Use case:** `handleLook` (function `orders`), checked again in `public.handle_look`.

Finding these orders is the order search with `has: ["needsLook"]`.
