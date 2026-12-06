# See as customer

## What it does

Opens the ordering screen as one customer location's people see it: its products, prices, usual order and past orders. It is for checking what a customer sees when they call with a question. Nothing can be ordered, changed or signed from it.

## Who may

Whoever may open the office (`office.open`). By default, **Administrator** and **Billing**.

## Rules

- **View only.** Placing, changing and signing are off while viewing, on screen and in the use cases: you act under your own sign-in, never in the customer's name.
- Only a location of your own business can be opened.
- Each time it is opened is recorded in the audit log, with who opened it and which location.
- A banner stays at the top while viewing, naming the location and its client, with **Exit**.

## What follows

- **Exit** returns to the location's page in the office. Closing the tab ends the view as well.
- The customer is not told.

## Steps on screen

### English

1. Open **Clients**, open the client, then open the location.
2. Under **See as customer**, tap **See as customer**. The ordering screen opens as that location sees it.
3. Tap **Exit** in the banner to go back.

### Español

1. Abra **Clientes**, abra el cliente y luego el local.
2. En **Ver como cliente**, toque **Ver como cliente**. Se abre la pantalla de pedidos como la ve ese local.
3. Toque **Salir** en el aviso para volver.

## Tool for agents

### `see_as_customer` (read)

- **Told to the model:** "Opens a location as its customer's people see it, view only, and records it in the audit log. Use it to check what a customer sees. It never places or changes anything."
- **Input:** `locationId` (uuid).
- **Permission:** `office.open`.
- **Confirmation:** no.
- **Use case:** `seeAsCustomer` (function `settings`).
