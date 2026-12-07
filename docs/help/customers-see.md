# What customers see, Signing and Drivers

## What it does

Sets, for the whole business, what customers see and hear of their orders, where they sign for deliveries, and whether drivers may invoice. A client or a location may answer for itself on its own page; until it does, the business's answer applies, shown there as **Default (Yes)** or **Default (No)**.

## Who may

Whoever may change the business's settings (`settings.manage`). By default, **Administrator**.

## Rules

- **What customers see** (a location may differ):
  - **Customers see the office's changes**: their order history shows what the office changed. Yes until changed.
  - **Tell everyone at a location**: everyone at a location hears of each of its orders, not only the person who placed it. No until changed.
  - **Notifications customers may get**: order confirmed, changed by the office, delivery day changed, delivered, answer to a cancel, corrected invoice. Each is allowed until turned off. Each person still picks their own among those allowed.
- **Signing** (a client may differ): **Customers sign on their own device**, on their own phone or computer. Yes until changed.
- **Drivers**: **Drivers may invoice** gives the ready-made Driver role the Invoice permission, or takes it away. **Roles** shows the same.
- Each change is saved as it is made and recorded in the audit log.

## What follows

- Locations and clients that have not answered for themselves follow the new answer at once.
- Nobody is told.

## Steps on screen

### English

1. Open **Business** from your profile menu.
2. Open **What customers see**, **Signing** or **Drivers**.
3. Tap a switch. **Saved** shows under it.

### Español

1. Abra **Negocio** desde su menú de perfil.
2. Abra **Lo que ven los clientes**, **Firma** o **Choferes**.
3. Toque un interruptor. Debajo aparece **Guardado**.

## Tool for agents

### `change_settings` (write), for what customers see, signing and drivers

- **Told to the model:** "Changes what the business's customers see and hear of their orders, where they sign, and whether drivers may invoice. A client or location may answer for itself; this sets the business's answer, which every other follows. Say back what will change and ask the person to confirm before saving."
- **Input:** `{ changes: [{ key, value }], confirmed }` with any of these keys: `history.clientSeesChanges`, `notices.everyoneAtLocation`, `signing.clientSigns`, `drivers.mayInvoice` (true or false), and `notices.allowances` (`{ order_confirmed, order_changed_by_office, delivery_moved, order_delivered, cancel_answered, invoice_corrected }`, each true or false; send all six).
- **Permission:** `settings.manage`.
- **Confirmation:** the person confirms what will change before it is saved.
- **Use case:** `changeSettings` (function `settings`).
