# What customers see, Signing and Drivers

## What it does

Sets, for the whole business, what customers see and hear of their orders, how and where invoices are signed, and whether drivers may invoice. A client or a location may answer for itself on its own page; until it does, the answer above it applies (a location follows its client, a client the business), shown there as **Default (Yes)**, **Default (Standard)** and so on.

## Who may

Whoever may change the business's settings (`settings.manage`). By default, **Administrator**.

## Rules

- **What customers see** (a location may differ):
  - **Customers see the office's changes**: their order history shows what the office changed. Yes until changed.
  - **Tell everyone at a location**: everyone at a location hears of each of its orders, not only the person who placed it. No until changed.
  - **Balances**: each location's people see what it owes and how much is overdue at the top of **Your orders**, and each invoice shows **Paid**, **Due** with its date, or **Overdue since** its date, with what is still owed when part was paid; their order history shows each payment and any taken off. Only their own location's, never another location's or client's, and never a payment's check number. No until changed. A client may differ (its own setting `customersSee`, set by an agent for now).
  - **Notifications customers may get**: order confirmed, changed by the office, delivery day changed, delivered, answer to a cancel, corrected invoice. Each is allowed until turned off. Each person still picks their own among those allowed.
- **Signing** (see [sign-invoice.md](sign-invoice.md) for what each answer does):
  - **Customers sign on their own device**, on their own phone or computer. Yes until changed. A client may differ.
  - **Before signing**: **Standard** (Did everything arrive?), **Own list** (the business's own reasons) or **None** (straight to the signature). Standard until changed. A client or a location may differ.
  - **Reasons**, with **Own list**: up to 12, each up to 60 characters, each said once, and each **All good** or **Needs a look** (see [needs-a-look.md](needs-a-look.md)). Added and taken off one at a time. A client or a location may keep its own list instead (**Own list of reasons**); off, it follows the list above it.
  - **Check the items**: on until changed. A client or a location may differ. Not offered with **None**.
  - **Short, damaged or refused**, with a reason, for a line not ticked: on until changed. The business's only. Off, a line left unticked is kept as **Not ticked**.
- **Drivers**: **Drivers may invoice** gives the ready-made Driver role the Invoice permission, or takes it away. **Roles** shows the same.
- Each change is saved as it is made and recorded in the audit log.

## What follows

- Locations and clients that have not answered for themselves follow the new answer at once.
- Nobody is told.

## Steps on screen

### English

1. Open **Business** from your profile menu.
2. Open **What customers see**, **Signing** or **Drivers**.
3. Tap a switch or a choice. **Saved** shows under it. With **Own list**, type a reason, choose **All good** or **Needs a look**, and tap **Add**; tap the choice under a reason to change it, or ✕ to take it off.
4. For one client or location: open it under **Clients**. Its choices start at **Default**; pick another to differ, or **Default** to follow again.

### Español

1. Abra **Negocio** desde su menú de perfil.
2. Abra **Lo que ven los clientes**, **Firma** o **Choferes**.
3. Toque un interruptor o una opción. Debajo aparece **Guardado**. Con **Propia**, escriba un motivo, elija **Todo bien** o **Por atender** y toque **Agregar**; toque la opción debajo de un motivo para cambiarla, o ✕ para quitarlo.
4. Para un cliente o un local: ábralo en **Clientes**. Sus opciones empiezan en **Por defecto**; elija otra para que sea distinto, o **Por defecto** para seguir de nuevo.

## Tool for agents

### `change_settings` (write), for what customers see, signing and drivers

- **Told to the model:** "Changes what the business's customers see and hear of their orders, how and where invoices are signed, and whether drivers may invoice. A client or location may answer for itself; this sets the business's answer, which every other follows. Say back what will change and ask the person to confirm before saving."
- **Input:** `{ changes: [{ key, value }], confirmed }` with any of these keys: `history.clientSeesChanges`, `notices.everyoneAtLocation`, `payments.customersSee`, `signing.clientSigns`, `signing.checkItems`, `signing.problemTypes`, `drivers.mayInvoice` (true or false), `signing.arrival` (`presets`, `reasons` or `none`), `signing.reasons` (a list of up to 12 reasons, each `{ name, needsLook }`), and `notices.allowances` (`{ order_confirmed, order_changed_by_office, delivery_moved, order_delivered, cancel_answered, invoice_corrected }`, each true or false; send all six).
- **Permission:** `settings.manage`.
- **Confirmation:** the person confirms what will change before it is saved.
- **Use case:** `changeSettings` (function `settings`).

### `save_signing_choices` (write), for one client or location

- **Told to the model:** "Sets how one client's invoices are signed, or one location's, where it differs from the level above: what is asked before the signature, its own list of reasons, and whether items are checked. Leave a choice out to follow the level above again. Say back what will change and ask the person to confirm before saving."
- **Input:** `{ clientId, locationId?, signing: { arrival?, reasons?: [{ name, needsLook }], checkItems? } }`, the client's or location's whole answer: what is left out follows the level above.
- **Permission:** `clients.manage`.
- **Confirmation:** the person confirms what will change before it is saved.
- **Use case:** `saveSigningChoices` (function `settings`), checked again in `public.save_signing_choices`.
