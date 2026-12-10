# Notifications and events

## What it does

One screen for every event of an order, as its history shows them: whether it shows on the order page, who is told, and how (in the app, by email, text, WhatsApp or the phone's own notifications). The business sets it for its team and, as a start, for its customers; a client or a location may answer for itself; each person turns their own notifications off or on.

## Who may

- **The business's events** (Your team and Customers): whoever may change the business's settings (`settings.manage`). By default, **Administrator**.
- **A client's or a location's**: whoever may manage clients (`clients.manage`). By default, **Administrator**.
- **A person's own**: everyone, for themselves.

## Rules

- **The events** are the steps of the order history, with the same icon and word: ordered, changed, products changed, delivery day changed, cancel asked, cancel withdrawn, kept, canceled, canceled by the business, invoiced, invoice taken back, invoice voided, invoice corrected, delivered, not delivered by day's end, signed for you, payment, payment taken off, credit memo, credit memo voided, payment overdue, still overdue (weekly), not invoiced, order reminder and favorite ready. Under **Team and account**, on Your team only: person added to the team, person removed from the team, role saved or removed, person's role changed, account key added or replaced, and messaging setup changed.
- **Every step of the history is an event or tells no one on purpose.** The steps that tell no one (a setting saved, the catalog, prices, routes, printers, a customer's people, printing, statements and product photos, which tell through their own runs) are listed with their reasons in the app's code, and a test fails on a new step that is neither.
- **Each answer follows the level above it** until a level answers for itself: a location follows its client, a client the business, the business the app's starting values. A level's screen shows what it follows tinted, with where it comes from (**From the client**), and **Reset** to follow it again. Nothing is locked.
- **Notification channels** (the business only): In-app, Email, Texts, WhatsApp and Alerts, each on or off for the whole business. In-app is always on. Texts and WhatsApp cost per message. A way that is off, or that the app cannot send on yet (**Soon**), shows faint in every grid and says why when tapped.
- **Tinted answers** are followed from above; the source most rows follow is said once above the grid, and a row names its own only where it differs.
- **Your team** (the business only):
  - **Order page**: whether the step shows in the office's order history. A step turned off is never lost: it waits under **Show all steps**.
  - **Goes to**: **Office**, **Delivery** (people whose role is **Assignable to routes**: the route's delivery person for that day, or all of them for a location on no route), or both. Anyone may take the delivery events; by default they go to delivery people only. Someone in the office whose role is also assignable to routes gets both.
  - **Notify by** (In-app, Email, Texts, WhatsApp, Alerts): how the team is told.
- **Customers** (the business, a client, a location):
  - **Order page**: whether the step shows in the customer's order history.
  - **Show who**: whether the customer sees the name of the business's person who did it. Off, they see the business's name.
  - **Notify by** (In-app, Email, Texts, WhatsApp, Alerts): how the customer is told.
  - **Tell** (a client or a location): **Whoever ordered** or **Everyone there**.
- **A person's own**: In-app and Email reach them for every event that goes to them until they turn one off. Texts, WhatsApp and Alerts reach them only once they turn them on. A person is never told of what they did themselves.
- **Notices go out at once**, on every channel, the moment what they tell of happens; only changes to an order (told as one, three minutes after the last) and a voided invoice (which waits three minutes) wait on purpose. A send that fails is tried again later.
- **Texts** go out from the business's own number, registered with the phone carriers for order and delivery notices, and only to a number whose latest answer about order texts from the business is yes (the opt-in page, or the switch in Preferences); a number that answered no, or never answered, is not texted even with Texts turned on. A text names the business, says the notice in one line, links to it in the app and ends with how to stop ("Reply STOP to opt out" / "Responda STOP para no recibir más"). Replying STOP stops every text from that number. The person needs a phone number on their account and Texts turned on for the event. Every event may go by text except the team's and the account's.
- **WhatsApp** goes out from the business's own WhatsApp number, only for events whose message Meta has approved in English and Spanish; every other event shows WhatsApp as **Soon**. Ready now: to delivery people, a new order, a change, a cancel, a delivery day moved and an order not marked delivered by the day's end; to customers, an order the business canceled or changed, a delivery day moved, and the answer to their cancel request (canceled as asked, or kept and still arriving). A delivery person's message names the order, the location and the delivery day, lists the items, and has a **See the load** button that opens Load on that day. An order too long for one WhatsApp message (about 1,000 characters) is not sent this way. A message not delivered within 12 hours is dropped and not charged. The person needs a phone number on their account and WhatsApp turned on for the event.
- **A customer's ways cover the orders they are told of**: every order at a location where everyone there is told; only their own where whoever ordered is told.
- **Orders others place** (a customer's own Preferences, only where one of their locations tells whoever ordered): on, they are also told of the orders others place there, a colleague's or the business's, on the same ways as their own. Off at first.
- **Not delivered by day's end**: an order not yet delivered or canceled at 8 pm on its delivery day, where the business is. Once per order. By default the office and the delivery people are told (In-app and Alerts); customers are not until a level turns it on.
- **Payment overdue**: an invoice still owed the day after its due day, once, from 9 am where the business is. **Still overdue (weekly)**: the same invoice again every 7 days while it is owed. By default the office hears Payment overdue in the app; Still overdue and the customers' copies start off.
- **A customer's copy of an invoice's notice** goes by email to the client's billing contacts who receive statements, in the client's document language, not to the location's people. It is not in a customer's own Preferences.
- **An email to someone with no account** (a billing contact, a location's address, a signer by email) ends with "To stop these emails, reply or contact" and the business's name, since they have no settings to change.
- **The signer** of an invoice is always kept on it.
- Payments, payments taken off, credit memos and their voiding, an invoice taken back and a colleague's order, change, cancel request or withdrawn request tell nobody until a level turns them on.
- **Cancel withdrawn**: a customer takes back their request to cancel. By default the office is told (In-app and Alerts), as for the request itself.
- **Invoice voided**: an invoice voided and not replaced. It waits three minutes: if a new invoice or a cancel of the order follows, that is told instead. Otherwise the office (In-app) and the customer (In-app, Email, Alerts) are told, with the voided number and the reason.
- **Team and account** events go to whoever manages them: the team's (a person added or removed, a role saved or removed, a person's role changed) to whoever may manage people and roles (`team.manage`); the account's (a key added or replaced, messaging setup changed) to whoever may change the business's settings (`settings.manage`). In-app and Email at first, never by text or WhatsApp. They are not in anyone else's Preferences. A customer's people and a save that leaves a person's role as it was tell no one. The email's button opens the settings it is about.
- Each change is saved as it is made and recorded in the audit log.

## What follows

- Levels and people that follow the changed answer follow the new one at once, for the next event.
- Nobody is told of the change.

## Steps on screen

### English

1. Open **Business** from your profile menu, then **Notifications and events**.
2. Under **Notification channels**, turn each one on or off for the whole business. Then choose **Your team** or **Customers**.
3. Tap a cell to turn it on or off. On a phone, tap an event to open its choices.
4. For one client or location: open it under **Clients**, then **Notifications and events**. Tinted answers come from above; change one to differ, or tap **Reset** to follow again.
5. For yourself: open **Preferences** from your profile menu, then **Notifications**, and turn each way of being told on or off. A way that cannot reach you is faint; tap it to see why. Where only whoever ordered is told, turn on **Orders others place** to hear of every order there.

### Español

1. Abra **Negocio** desde su menú de perfil y luego **Avisos y eventos**.
2. En **Canales de aviso**, active o desactive cada uno para todo el negocio. Luego elija **Su equipo** o **Clientes**.
3. Toque una casilla para activarla o desactivarla. En un teléfono, toque un evento para abrir sus opciones.
4. Para un cliente o un local: ábralo en **Clientes** y luego **Avisos y eventos**. Las respuestas tenues vienen de arriba; cambie una para que sea distinta, o toque **Restablecer** para seguir de nuevo.
5. Para usted: abra **Preferencias** desde su menú de perfil, luego **Avisos**, y active o desactive cada forma de avisarle. Una forma que no puede llegarle se ve tenue; tóquela para ver por qué. Donde solo se avisa a quien pidió, active **Pedidos de otros** para enterarse de todos los pedidos allí.

## Tool for agents

### `read_event_settings` (read)

- **Told to the model:** "Reads the business's events, a client's or a location's: for each event, its own answers and those it follows from above, and whether everyone at the location is told."
- **Input:** `{ clientId?, locationId? }`, neither for the business.
- **Permission:** `settings.manage` for the business; `clients.manage` for a client or location.
- **Use case:** `readEventSettings` (function `settings`).

### `save_event_settings` (write)

- **Told to the model:** "Changes how events show and who is told, for the business, a client or a location. A value of null follows the level above again. The team's answers are the business's alone. Say back what will change and ask the person to confirm before saving."
- **Input:** `{ place: { clientId?, locationId? }, changes: [{ side, event, setting, value }] }`: `side` is `team` or `customers`; `setting` is `page`, `who` (customers), `office` or `drivers` (team), or a channel (`in_app`, `email`, `sms`, `whatsapp`, `push`); `value` is true, false or null.
- **Permission:** `settings.manage` for the business; `clients.manage` for a client or location.
- **Confirmation:** the person confirms what will change before it is saved.
- **Use case:** `saveEventSettings` (function `settings`), checked again in `public.save_event_settings`.

### `save_tell_everyone` (write)

- **Told to the model:** "Sets whether everyone at a client's locations, or one location, is told of each order, or only whoever placed it. Null follows the level above again. Say back what will change and ask the person to confirm before saving."
- **Input:** `{ place: { clientId?, locationId? }, everyone }`, true, false or null.
- **Permission:** `clients.manage`.
- **Confirmation:** the person confirms what will change before it is saved.
- **Use case:** `saveTellEveryone` (function `settings`), checked again in `public.save_tell_everyone`.

### `my_events` (read)

- **Told to the model:** "Reads the events the signed-in person may be told of, and for each way of being told whether it is on and whether it is their own choice. For a customer with a location that tells only whoever ordered, also whether 'Orders others place' is on."
- **Input:** none.
- **Permission:** any signed-in person, for themselves.
- **Use case:** `myEvents` (function `notifications`).

### `set_my_event` (write)

- **Told to the model:** "Turns one way of being told of one event on or off for the signed-in person; null goes back to the business's answer. Say back what will change before saving."
- **Input:** `{ event, channel, on }`, `on` true, false or null.
- **Permission:** any signed-in person, for themselves.
- **Use case:** `setMyEvent` (function `notifications`), checked again in `public.set_event_choice`.

### `set_my_others_orders` (write)

- **Told to the model:** "Turns 'Orders others place' on or off for the signed-in customer: whether they are also told of orders others place at their locations that tell only whoever ordered, on the same ways as their own. Only offered where `my_events` gives `othersOrders`. Say back what will change before saving."
- **Input:** `{ on }`, true or false.
- **Permission:** a client's person, for themselves, with a location that tells whoever ordered.
- **Use case:** `setMyOthersOrders` (function `notifications`), checked again in `public.set_others_orders`.
