# Mark an order delivered

## What it does

Records that an invoiced order was delivered when nobody signs on a screen: under the signature the customer already gave before delivery, or as signed on paper, with a photo of the paper if there is one.

## Who may

The office and drivers (`deliveries.record`). Customers do not mark orders delivered; they sign (see [sign-invoice.md](sign-invoice.md)).

## Rules

- Only an invoice issued in the app, for an order not yet delivered or canceled.
- **Signed before delivery:** the screen says who signed and when, and the delivery is recorded under that signature, as received, not checked. Nobody signs again.
- **Not signed:** it is recorded as signed on paper. Nobody is named, and the photo is optional.
- Once saved it cannot be changed. A delivered order is final; anything wrong after that waits for credit memos.

## What follows

- The order is delivered. The customer is told, where the business lets them hear of it.
- Under the customer's signature, the office is told it was received but not checked.
- The history shows **Signed, not checked** or **Delivered, signed on paper**.

## Steps on screen

### English

1. Open the order.
   - **Signed already:** tap **Mark delivered**. On a phone it is in the bottom toolbar; on a desk it is under the invoice; a driver sees it at the stop.
   - **Not signed:** tap **Delivery without electronic signature**. On a phone it is under **Actions**, in the middle of the bottom bar; a driver taps **Signed on paper**.
2. Check what the screen says. To record a paper signature, tap **Photo of the signed paper** to add one if you have it.
3. Tap **Mark delivered**. It cannot be changed after.

### Español

1. Abra el pedido.
   - **Ya firmada:** toque **Marcar entregado**. En el teléfono está en la barra de abajo; en la computadora, bajo la factura; el repartidor lo ve en la parada.
   - **Sin firma:** toque **Entrega sin firma electrónica**. En el teléfono está en **Acciones**, en el centro de la barra de abajo; el repartidor toca **Firmado en papel**.
2. Revise lo que dice la pantalla. Para una firma en papel, toque **Foto del papel firmado** para añadir una foto si la tiene.
3. Toque **Marcar entregado**. Después no se puede cambiar.

## Tool for agents

### `mark_delivered` (write)

- **Told to the model:** "Marks an invoiced order delivered when the customer already signed before delivery (under that signature), or when it was signed on paper. Use it when a driver or the office says an order was dropped off. It never makes up a signature. Ask which order, by number, if it is not clear."
- **Input:** `{ reference: string, onPaper?: boolean }`. When the order was signed before delivery, the delivery goes under that signature and `onPaper` is ignored. Otherwise it is recorded as signed on paper. A photo is added on a screen, not by an agent.
- **Permission:** `deliveries.record` (the office and drivers).
- **Confirmation:** yes. The agent prepares it and gets back a plain summary, "Mark order 1081 delivered, under Test chef's signature of Dec 4", and a person confirms (task 1.41).
- **Use case:** `recordDelivery` with `outcome` `not_checked` and `useEarly: true`, or `outcome` `signed_on_paper`.
