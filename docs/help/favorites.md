# Keep and use favorites

## What it does

A favorite keeps an order's products and quantities under a name, so a location can use it again in one tap. It opens in the review to check and send; nothing sends by itself unless the favorite is set to (see [favorites-send-on-their-own.md](favorites-send-on-their-own.md)). A reminder tells one person to order on the days they choose.

## Who may

- **Keep, use, change, update or remove a favorite, or set one aside for today:** anyone who may place orders at the location (`orders.place`). A favorite belongs to the location, not to the person who kept it. By default, every customer user of the location.
- **Set a reminder:** each person, for themselves, at a location where they may place orders.
- **Allow them at all:** the business, under **What customers can use** (see [customer-features.md](customer-features.md)): favorites and reminders are on unless turned off; days on a favorite need **Favorites ready on set days**.

## Rules

- A location keeps at most 20 favorites. A name is 1 to 40 characters; a favorite holds 1 to 300 products, each once, each with a quantity above zero.
- Prices are never kept. A favorite used is priced at the day's prices, as any order.
- Products the business no longer lists are left out when a favorite is kept or updated, and left out of the cart when it is used. One with none of its products listed is refused.
- **Update favorite** replaces its products and quantities with the order in hand, whole, only after a question saying what changes and, for one on a schedule, when it next goes. Its name, days, time and sending on its own stay as they are. Requests to the office are not kept in a favorite.
- A favorite's days and time: on those days, from that time, it waits at the top of Products, ready to check and send, unless the location has already ordered that day. The time is before the ordering cutoff; later times are not offered.
- **Not today** sets it aside for the business's today, not the device's. On a favorite that sends on its own, it stops today's send (**Stop today's send** in the review).
- Removing a favorite always works, even where favorites are turned off, and stops a send of today already told of. On the Favorites tab it leaves with Undo for a few seconds first.
- A reminder with no days is off. It reminds only on a day the location has no order yet, at its time.
- Where the business turns a feature off, it disappears and the server refuses it; what was kept stays and comes back when it is turned on again.

## What follows

- A favorite, its days and its products are shared by everyone who orders for the location; a change shows for all of them at their next look.
- A reminder goes to that person alone, by the channels they chose (see [notifications-and-events.md](notifications-and-events.md)).

## Steps on screen

### English

**Keep the order in hand as a favorite**

1. Review the order, then press **Save as favorite**.
2. Give it a name (it starts as its delivery day's, "Friday order") and press **Save**.

**Use a favorite**

1. Open the **Favorites** tab. On a computer, the list beside it (or the up and down keys) picks a favorite and fills the order with it; the search finds one by its name or a product in it. Each card shows its name and who created it; over its picture, **Auto** with a bolt when it sends on its own, or **Scheduled**; under it, its total and how many products; then when it was last ordered (a green check when that was today) and, once it has a schedule, when it goes next (and at what time) and its days.
2. On a phone, tap its picture or name. Its products go into the order (it asks first if the order already has products), and the review opens.
3. On a computer, tap its picture or name. Its products replace the order beside it, which takes the favorite's name. An order put together under **Products** is asked about first, then goes to the review. Change quantities there, press **Update favorite** to keep the changes in the favorite, then **Review**.
4. If it already went out today, a banner above the order says so, and at what time; one without days that went out earlier this week says when. It only tells: you can still send it again.
5. Change what you need and send it. Its **•••** opens its details (name, days, time, sending on its own), not the order.

**Update a favorite from the review**

1. In the review of an order filled from a favorite ("From your favorite …"), change the products or quantities.
2. Press **Update favorite**. It asks first: what will change, counted, and, for one that sends on its own or is scheduled, when it next goes. Press **Yes** to keep the changes, or **Keep it as it was**. It says **Favorite updated**.

**Name, days and time; remove**

1. On **Favorites**, press ••• on the favorite.
2. Change the name, the days or the time, and press **Save**; or press **Remove**, then **Undo** within a few seconds to keep it.
3. On a computer it opens wide: the name at the top (the pencil renames it; Enter keeps the new name, Escape drops it), when it last went out, the schedule on the left, and its products and what it sent on its own on the right. **Auto-order** turns sending on its own on or off at once; the days and time say what they do (**Order days** and **Send time** when it sends on its own, **Ready to review on** and **Available from** when you check and send it). Once something changes, press **Save changes**, or **Cancel** to put it back; otherwise **Done**. **Remove saved order** asks first.

**Set a reminder**

1. Press "Remind me to order" under the order, in the order panel on a computer or in the order drawer on a phone (a green clock with a check and the days and time mean a reminder is on). It starts on the days the location usually orders.
2. Choose the days and the time, then **Turn on**; **Turn off** stops it.

### Español

**Guardar el pedido como favorito**

1. Revise el pedido y pulse **Guardar como favorito**.
2. Póngale un nombre (empieza con el de su día de entrega, "Pedido del viernes") y pulse **Guardar**.

**Usar un favorito**

1. Abra la pestaña **Favoritos**. En una computadora, la lista al lado (o las flechas arriba y abajo) elige un favorito y llena el pedido con él; la búsqueda lo encuentra por su nombre o por un producto. Cada tarjeta muestra su nombre y quién lo creó; sobre su foto, **Auto** con un rayo si se envía solo, o **Programado**; debajo, su total y cuántos productos; luego cuándo se pidió por última vez (con una marca verde si fue hoy) y, cuando tiene horario, cuándo va el próximo (y a qué hora) y sus días.
2. En un teléfono, toque su foto o su nombre. Sus productos pasan al pedido (si el pedido ya tiene productos, pregunta antes) y se abre la revisión.
3. En una computadora, toque su foto o su nombre. Sus productos reemplazan el pedido de al lado, que toma el nombre del favorito. Si el pedido se armó en **Productos**, primero se pregunta y luego pasa a la revisión. Cambie las cantidades allí, pulse **Actualizar favorito** para guardar los cambios en el favorito y luego **Revisar**.
4. Si ya salió hoy, un aviso sobre el pedido lo dice, y a qué hora; uno sin días que salió antes esta semana dice cuándo. Solo avisa: puede enviarlo otra vez.
5. Cambie lo que necesite y envíelo. Su **•••** abre sus detalles (nombre, días, hora, envío solo), no el pedido.

**Actualizar un favorito desde la revisión**

1. En la revisión de un pedido hecho desde un favorito ("De su favorito …"), cambie los productos o las cantidades.
2. Pulse **Actualizar favorito**. Primero pregunta: qué cambiará, contado, y, si se envía solo o está programado, cuándo sale el próximo. Pulse **Sí** para guardar los cambios, o **Dejarlo como estaba**. Dice **Favorito actualizado**.

**Nombre, días y hora; quitar**

1. En **Favoritos**, pulse ••• en el favorito.
2. Cambie el nombre, los días o la hora y pulse **Guardar**; o pulse **Quitar**, y **Deshacer** en unos segundos para dejarlo.
3. En una computadora se abre amplio: el nombre arriba (el lápiz lo cambia; Intro guarda el nombre nuevo, Escape lo descarta), cuándo salió por última vez, el horario a la izquierda, y sus productos y sus envíos automáticos a la derecha. **Automático** activa o desactiva el envío solo al instante; los días y la hora dicen lo que hacen (**Días de pedido** y **Hora de envío** cuando se envía solo, **Listo para revisar el** y **Disponible desde** cuando usted lo revisa y lo envía). Si cambia algo, pulse **Guardar cambios**, o **Cancelar** para dejarlo como estaba; si no, **Listo**. **Quitar pedido guardado** pregunta antes.

**Poner un recordatorio**

1. Pulse "Recordarme pedir" debajo del pedido, en el panel del pedido en una computadora o en el cajón del pedido en un teléfono (un reloj verde con una marca y los días y la hora indican que hay un recordatorio activo). Empieza con los días en que el local suele pedir.
2. Elija los días y la hora y pulse **Activar**; **Apagar** lo detiene.

## Tool for agents

### `save_favorite` (write)

- **Told to the model:** "Keeps products and quantities as a new favorite of a location, under a name, for everyone who orders there. Products no longer listed are left out. Prices are never kept. Safe to repeat with the same id."
- **Input:** `{ id, locationId, name, lines: [{ productId, quantity }], fromOrder? }`: an id the caller makes, 1 to 300 lines, quantities in thousandths.
- **Permission:** `orders.place` at the location; the `favorites` feature in force. Refused past 20 favorites (`too_many`).
- **Confirmation:** none.
- **Use case:** `saveFavorite` (function `orders`), checked again in `public.save_favorite`.

### `set_favorite_lines` (write)

- **Told to the model:** "Replaces a favorite's products and quantities, whole, such as with the order being reviewed. Its name, days, time and sending on its own stay. Products no longer listed are left out."
- **Input:** `{ id, lines: [{ productId, quantity }] }`.
- **Permission:** `orders.place` at the favorite's location; the `favorites` feature in force. A removed favorite is refused as stale.
- **Confirmation:** none; say which favorite was updated.
- **Use case:** `setFavoriteLines` (function `orders`), checked again in `public.set_favorite_lines`.

### `set_favorite` (write)

- **Told to the model:** "Sets a favorite's name, days (0 Sunday to 6 Saturday) and time, whole each time. Days need the schedules feature; the time must be before the ordering cutoff. No days takes them off."
- **Input:** `{ id, name, days, at }`: `at` as "HH:MM".
- **Permission:** `orders.place` at the favorite's location; `favorites`, and `schedules` when the days change.
- **Confirmation:** none.
- **Use case:** `setFavorite` (function `orders`), checked again in `public.set_favorite`.

### `remove_favorite` (write)

- **Told to the model:** "Removes a favorite of a location, with its days and sending on its own. Always allowed to whoever may order there."
- **Input:** `{ id }`.
- **Permission:** `orders.place` at the favorite's location.
- **Confirmation:** the person confirms; there is no undo through the tool.
- **Use case:** `removeFavorite` (function `orders`), checked again in `public.remove_favorite`.

### `skip_favorite` (write)

- **Told to the model:** "Sets a favorite aside for the business's today: it is no longer offered as ready, and if it sends on its own, today's send stops."
- **Input:** `{ id, locationId }`.
- **Permission:** `orders.place` at the location.
- **Confirmation:** none.
- **Use case:** `skipFavorite` (function `orders`), checked again in `public.skip_favorite`.

### `set_reminder` (write)

- **Told to the model:** "Sets the signed-in person's reminder to order at a location: the days and time it reminds them, only on days with no order yet. No days turns it off."
- **Input:** `{ locationId, days, at }`.
- **Permission:** `orders.place` at the location; the `reminders` feature in force to turn it on. Off always works.
- **Confirmation:** none.
- **Use case:** `setReminder` (function `orders`), checked again in `public.set_reminder`.
