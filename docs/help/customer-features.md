# Choose what customers can use

## What it does

Turns on or off what a business's customers can use beyond placing an order: favorites, reminders to order, favorites ready on set days, favorites that send on their own, and the pictures view. A customer (a client and all its locations) can differ from the business.

## Who may

- For the whole business: whoever may change the business's settings (`settings.manage`). By default, **Administrator**.
- For one customer: whoever keeps clients (`clients.manage`). By default, **Administrator**.

## Rules

- **Favorites** (on unless turned off): customers keep an order they repeat under a name and use it again in one tap. They check it before it goes.
- **Reminders to order** (on unless turned off): a person picks days and a time and is reminded only when no order is in yet.
- **Favorites ready on set days** (on unless turned off; needs Favorites): a favorite can have days and a time. On those days it waits at the top of the customer's screen, ready to check and send, unless it is set to send on its own. Its time is before the ordering cutoff (under **Deliveries**); later times are not offered.
- **Pictures view** (on unless turned off): on a tablet or computer, products can show as large photos instead of a list. Phones keep the list. It shows only while product photos are on, under **Brand**. Where it is on, the customer picks **List** or **Pictures** beside the search; the choice is the person's and follows them to another device. On a wide screen the categories also run down the side of the list.
- **Suggest a favorite** (on unless turned off; needs Favorites): once a location has sent much the same order 3 times in 8 weeks (4 of every 5 products shared), Your usual offers to keep it as a favorite, naming its first products. **Keep it** saves it, named by its delivery day ("Friday order") where every one went the same day; **No thanks** stops offering that order on that device. Nothing is offered while a favorite already holds an order alike.
- A feature that needs another is off while that one is off: no days on favorites without favorites, and nothing sends on its own without days.
- **Favorites that send on their own** (off unless turned on; needs Favorites ready on set days): a favorite with days can send itself at its time, in the name of whoever turns it on, at the day's prices. Everyone at the location is told when it is turned on and an hour before. If they already have an order for that day, or a product is no longer sold, it asks instead and waits until ordering closes. See [favorites-send-on-their-own.md](favorites-send-on-their-own.md).
- Turned off, a feature disappears from the customer's screens at their next visit, and the server refuses it, whoever asks: a person, the assistant or an outside AI app. Removing a favorite or turning a reminder off always works.
- Nothing the customer set up is deleted. Their favorites, a favorite's days and their reminders are kept and come back when the feature is turned on again. While a feature is off, its reminders and "ready to send" notices are not sent.
- A customer's own choice wins over the business's. **Default** follows the business's choice, whatever it becomes.

## What follows

- Customers see the change the next time they open the app.
- Each change is kept in the audit log with what it was before.

## Steps on screen

### English

For the whole business:

1. Open **Business** from your profile menu, then **Orders**.
2. Under **What customers can use**, turn each one on or off. Each line says what the customer sees.

For one customer:

1. Open **Business**, then **Clients**, and open the customer.
2. Under **What this customer can use**, choose **As the business**, **Yes** or **No** for each one.

### Español

Para todo el negocio:

1. Abra **Negocio** desde su menú de perfil, luego **Pedidos**.
2. En **Qué pueden usar los clientes**, active o apague cada uno. Cada línea dice lo que ve el cliente.

Para un cliente:

1. Abra **Negocio**, luego **Clientes**, y abra el cliente.
2. En **Qué puede usar este cliente**, elija **Como el negocio**, **Sí** o **No** en cada uno.

## Tool for agents

### `change_settings` (write), settings `customers.favorites`, `customers.reminders`, `customers.schedules`, `customers.autoSend`, `customers.suggestFavorites`, `customers.pictureView`

- **Told to the model:** "Turns a customer feature on or off for the whole business. Off hides it from customers and the server refuses it; what customers set up is kept. Days on favorites need favorites on; sending on its own needs days on."
- **Input:** `{ changes: [{ key: "customers.favorites", value: false }] }`; each value true or false.
- **Permission:** `settings.manage`.
- **Confirmation:** none; it can be turned back at once.
- **Use case:** `changeSettings` (function `settings`), checked again in `public.save_business_settings`.

### `save_client_features` (write)

- **Told to the model:** "Sets what one customer's people may use where it differs from the business: favorites, reminders, schedules (favorites ready on set days), autoSend, pictureView, suggestFavorites. Null puts the business's choice back."
- **Input:** `{ clientId, favorites?, reminders?, schedules?, autoSend?, pictureView?, suggestFavorites? }`, each true, false or null.
- **Permission:** `clients.manage`.
- **Confirmation:** none.
- **Use case:** `saveClientFeatures` (function `settings`), checked again in `public.save_client_features`. Reading them: `clientSettings` gives `defaults.features` and `client.features`.

### `set_product_look` (write)

- **Told to the model:** "Sets how products show for the signed-in person on a tablet or computer: list or pictures. Only their own; phones always show the list, and pictures show only where the business allows the Pictures view."
- **Input:** `{ look }`, `list` or `pictures`.
- **Permission:** any signed-in person, for themselves.
- **Confirmation:** none.
- **Use case:** `setProductLook` (function `orders`), kept on the person's memberships (`product_look`).
