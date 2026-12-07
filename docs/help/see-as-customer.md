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

- **Exit** returns to the screen it was opened from. Closing the tab ends the view as well.
- The customer is not told.

## Steps on screen

### English

1. From any office screen, open your profile menu and tap **See as customer**. Find the location by its name or its client's, and tap it.
2. Or open **Clients**, the client, then the location, and under **See as customer** tap **See as customer**.
3. The ordering screen opens as that location sees it. Tap **Exit** in the banner to go back.

### Español

1. Desde cualquier pantalla de la oficina, abra su menú de perfil y toque **Ver como cliente**. Busque el local por su nombre o el de su cliente, y tóquelo.
2. O abra **Clientes**, el cliente y luego el local, y en **Ver como cliente** toque **Ver como cliente**.
3. Se abre la pantalla de pedidos como la ve ese local. Toque **Salir** en el aviso para volver.

## Tool for agents

### `see_as_customer` (read)

- **Told to the model:** "Opens a location as its customer's people see it, view only, and records it in the audit log. Use it to check what a customer sees. It never places or changes anything."
- **Input:** `locationId` (uuid).
- **Permission:** `office.open`.
- **Confirmation:** no.
- **Use case:** `seeAsCustomer` (function `settings`).
