# Let a favorite send on its own

## What it does

A favorite with days can send itself at its time, so a location's usual order goes in without anyone opening the app. Before it goes, everyone who orders for the location is told, and if anything looks wrong it asks instead of sending.

## Who may

- **Turn it on or off:** anyone who may place orders at the location (`orders.place`), where the business allows it. By default, every customer user of the location.
- **Answer a send** (send it, don't send, stop this one, stop sending on its own): anyone who may place orders at the location.
- **Allow it at all:** the business, under **What customers can use** (see [customer-features.md](customer-features.md)). Off unless the business turns it on.

## Rules

- Only a favorite with days can send on its own. It sends on those days, at its time, which is always before the ordering cutoff.
- It is sent in the name of whoever turned it on, through the same send a person makes: the day's prices, the business's delivery days, the person's right to order there, all checked again each time. The order shows "Sent on its own", with the favorite's name and who set it.
- When it is turned on, everyone who orders for the location is told: what it is, who set it, and when it goes.
- An hour before its time, everyone is told it will go, with **Stop this one** and **Stop sending on its own**.
- At its time it **holds and asks** instead of sending when:
  - the location already has an order for that delivery day ("You already have order 1049 for Thu, Dec 10, so Weekday was not sent. Send it too?");
  - a product in it is no longer sold;
  - the person who set it may no longer order there.
- A held send waits for an answer until ordering for its delivery day closes. With no answer by then it is **not sent**, and everyone is told it was not sent for lack of an answer.
- It never asks, and is not sent, when the business has no delivery day to order for, or ordering for that day has already closed. Everyone is told.
- **Not today** on the favorite, **Stop this one**, or turning it off are kept quietly: someone chose it.
- **Send it** on a held send sends the favorite's products still sold, as the person's own order, for the send's delivery day. Sending it twice makes one order.
- Turning it off, or removing the favorite, stops a send already told of today.
- Every day it was due is kept: sent (and which order), held and who was asked, or not sent and why. Anyone at the location can look it up on the favorite; the office can see it too.
- Where the business turns the feature off, nothing more sends. What was set stays, and comes back when it is turned on again.

## What follows

- The location's people are told (in the app, and by email or app alert as each chose) when it is turned on, an hour before each send, when one holds and asks, and when one was not sent.
- The order appears for the office like any other, marked as sent on its own.
- Turning it on or off and every answer are kept in the audit log, with who did it.

## Steps on screen

### English

To turn it on:

1. On **Favorites**, press ✎ on the favorite (**Name and days**).
2. Give it days and a time, and press **Save**.
3. Turn on **Sends on its own**. Its line says: "This sends on its own. If you already have an order for that day, we ask you first."

When it asks:

1. At the top of **Products** or **Favorites**, read the question.
2. Press **Send it** to send it too, or **Don't send**. We wait until ordering closes.

Before it goes:

1. At the top of **Products** or **Favorites**, press **Stop this one** to skip today, or **Stop sending on its own** to turn it off.

To see what happened:

1. On **Favorites**, tap the favorite's pictures or name. Under **Sent on its own**, each day says whether it was sent, and why not.

### Español

Para activarlo:

1. En **Favoritos**, pulse ✎ en el favorito (**Nombre y días**).
2. Póngale días y hora, y pulse **Guardar**.
3. Active **Se envía solo**. Su línea dice: "Se envía solo. Si ya tiene un pedido para ese día, le preguntamos antes."

Cuando pregunta:

1. Arriba en **Productos** o **Favoritos**, lea la pregunta.
2. Pulse **Enviarlo** para enviarlo también, o **No enviar**. Esperamos hasta el cierre de pedidos.

Antes de que salga:

1. Arriba en **Productos** o **Favoritos**, pulse **Detener este** para saltar hoy, o **Ya no enviar solo** para apagarlo.

Para ver qué pasó:

1. En **Favoritos**, toque las fotos o el nombre del favorito. En **Enviado solo**, cada día dice si se envió, y por qué no.

## Tool for agents

### `set_favorite_auto_send` (write)

- **Told to the model:** "Turns a favorite's sending on its own on or off. On, it sends on its days at its time in the signed-in person's name, telling everyone at the location first and asking instead when the location already has an order for that day or a product is no longer sold. Needs days on the favorite and the business's permission. Off always works and stops today's send."
- **Input:** `{ id, on }`: the favorite's id, true or false.
- **Permission:** `orders.place` at the favorite's location; turning on also needs the `autoSend` feature in force.
- **Confirmation:** the person confirms turning it on, since orders will then go without them; off needs none.
- **Use case:** `setFavoriteAutoSend` (function `orders`), checked again in `public.set_favorite_auto_send`.

### `answer_scheduled_send` (write)

- **Told to the model:** "Answers a favorite's send of today: send (only a held one; sends its products still sold as the person's own order for the send's day), dont_send (a held one), stop (one told of, not yet sent), or stop_schedule (turns sending on its own off, and stops today's). A send already over is refused as stale."
- **Input:** `{ id, answer }`: the send's id, and `send`, `dont_send`, `stop` or `stop_schedule`.
- **Permission:** `orders.place` at the send's location.
- **Confirmation:** the person confirms `send`, which places an order; the others need none.
- **Use case:** `answerScheduledSend` (function `orders`), checked again in `public.answer_scheduled_send`. The sends are read with the location's favorites (`scheduled_sends`).
