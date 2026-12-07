# Sign an invoice

## What it does

Records a signature on an issued invoice, and whether the order was delivered. Delivered is always said by the person signing. A signature alone never makes an order delivered.

## Who may

- **The office and drivers** (`deliveries.record`), on the business's own device, handed to whoever signs.
- **The customer's people** (`deliveries.sign`), on their own phone or computer, at the locations they may open, where the business lets customers sign (Settings → Signing; a client may differ).

## Rules

- Only an invoice issued in the app, for an order not yet delivered or canceled, can be signed.
- **What is asked before the signature** is set by the business (Settings → Signing → **Before signing**), and a client or a location may answer otherwise on its page:
  - **Standard**: **Did everything arrive?**
    - **Everything arrived**: the order is delivered.
    - **Check the items** (where checking the items is on): each line is ticked, or said what happened to it. The order is delivered, with any problems recorded.
    - **Can't check now**: the order is delivered, not checked. The office is told.
    - **Not delivered yet**: the invoice is signed and the order waits for its delivery to be recorded. Before the delivery day this answer comes first.
  - **Own list**: **How was it received?**, with the business's own reasons (a client or a location may have its own list instead), and **Check the items** where it is on. A reason counts as delivered in full: the invoice stays as it is and no credit follows. It claims only itself, never that everything arrived: the signed copy reads "Signed for invoice 1234 · Left with security". A reason the business marked **Needs a look** also tags the order for the office, never for the customer (see [needs-a-look.md](needs-a-look.md)). An own list with no reasons asks nothing.
  - **None**: straight to the signature. The order is delivered in full, and the signed copy reads "Signed for invoice 1234".
- **Checking the items** is on unless the business, a client or a location turns it off.
- **Short, damaged or refused** is the business's choice, for every location. On, a line not ticked says what happened (short with how many came, damaged or refused) and why (optional). Off, a line left unticked needs nothing more: it is kept as **Not ticked**, so the office sees it, and changes nothing on the invoice.
- **A comment** may go with every signature, whatever is asked, and with a delivery marked (see [mark-delivered.md](mark-delivered.md)). Up to 280 characters, printed under the signature on the signed copy.
- **Who signs** is picked from a list that opens on the phone:
  - On the customer's own device: the person signed in, or someone else allowed to sign at that location. A name cannot be typed there.
  - On the business's device: someone allowed to sign at the location, or, last, **Someone not listed**, whose full name is typed, with their email if they give one (optional). A location that lists nobody asks for the name at once.
- **Against fraud:**
  - A name typed in is never an authorized signer and gets no access. It is kept at the location, marked as added at a delivery, and the office is told. Only the office adds someone to the people allowed to sign.
  - A name typed in never takes the place of someone allowed to sign: typing an authorized signer's name records a separate, unauthorized name.
  - The signed copy says it was signed on the distributor's device.
  - **The location's people are told of every signature taken on the business's device**, whatever the signer is told.
- An invoice is signed before delivery once. After that it is only marked delivered (see [mark-delivered.md](mark-delivered.md)). A customer can record the arrival themselves from the delivery day.
- A signature counts for the invoice issued now. When that invoice is voided or revised, its signature stays with it, and the new one is signed again. The Void sheet says who signed.
- The signature, the time, the answer, the reason and the comment cannot be changed once saved. The invoice itself never changes: the signed copy is drawn beside the one issued.
- The server checks every rule again, whatever the screen showed: an answer, a reason or a problem the location does not offer is refused.

## What follows

- A signed copy of the invoice is kept, with the signature, what was said (for example "Received with problems", "Received, some items not ticked" or "Signed for invoice 1234 · Left with security") and the comment.
- The order's history shows **Signed**, **Signed, all received**, **Signed, with problems** or **Signed, not checked**; with a reason, the reason; with lines left unticked, a **Not ticked** tag.
- The office is told of every signature. The customer is told the order was delivered, unless the answer was **Not delivered yet**.
- **The person named is told.** Whoever is named as the signer hears of it every time, even when they signed themselves on their own device. Signed by someone else (chosen from the list, or on the office's or driver's device): "Invoice 83 signed in your name · order 1081", naming whose device it was. Signed themselves: "You signed invoice 83 · order 1081… If it was not you, tell the business." On for every business; the office turns it off in Settings → Notices ("Tell the person who signs"), and a location may differ, on its client's page. A name typed in with an email gets the signed copy by email, attached (no sign-in needed).
- **Signed on the business's device, the location's people are told** too, everyone who may open it: "Invoice 83 signed by Rosa Diaz · order 1081", naming whose device it was. It is sent in the app, by email and by push, as each person chose. This is always on.
- Signing as yourself on your own device tells nobody else.

## Steps on screen

### English

1. Open the order and tap **Sign**. A driver taps **Sign now** at the stop. A customer taps **Sign** on the order.
2. Read the invoice if needed, then answer what is asked: **Did everything arrive?** (**Everything arrived**, **Check the items**, **Can't check now** or **Not delivered yet**), or **How was it received?** with one of the reasons. Where nothing is asked, the screen opens at the signature.
3. With **Check the items**, tick what came, or say what happened to a line, then tap **Continue**.
4. Under **Who is signing?**, tap the list and pick the person. On the distributor's device, pick **Someone not listed** for anyone else, type their full name, and add their email if they give one.
5. Sign in the box. Add a **Comment** if needed.
6. Check the name and the answer, and tap **Save**. It cannot be changed after.

### Español

1. Abra el pedido y toque **Firmar**. El repartidor toca **Firmar ahora** en la parada. El cliente toca **Firmar** en el pedido.
2. Lea la factura si hace falta y responda lo que se pregunta: **¿Llegó todo?** (**Llegó todo**, **Revisar productos**, **No puedo revisar** o **Aún no ha llegado**), o **¿Cómo se recibió?** con uno de los motivos. Si no se pregunta nada, la pantalla abre en la firma.
3. Con **Revisar productos**, marque lo que llegó o diga qué pasó con un producto, y toque **Seguir**.
4. En **¿Quién firma?**, toque la lista y elija a la persona. En el equipo del distribuidor, elija **Otra persona** para cualquier otra, escriba su nombre completo y agregue su correo si lo da.
5. Firme en el recuadro. Agregue un **Comentario** si hace falta.
6. Revise el nombre y la respuesta, y toque **Guardar**. Después no se puede cambiar.

## Tools for agents

A signature has to be drawn by the person signing, on a screen. An agent never signs and never makes a signature. What an agent does around signing:

### `get_signing_status` (read)

- **Told to the model:** "Whether an order's invoice can be signed, who signed it and when, on whose device, the answer given (delivered, with problems, not checked, not delivered yet, or the location's own reason), any lines not ticked, the comment, and whether the order is delivered. Use it to answer 'did they sign?' or 'was it delivered?'."
- **Input:** `{ reference: string }`, an order number.
- **Permission:** anyone who may open the order (the office, drivers, and the customer's people at that location). Row-level security decides.
- **Confirmation:** none, it only reads.

### `send_to_sign` (write, proposed, not built)

- **Told to the model:** "Asks the customer to sign an invoice on their own phone: sends the person who placed the order, or one named, a link to the signing screen."
- **Input:** `{ reference: string, to?: contactId }`.
- **Permission:** `deliveries.record`; only where the business lets customers sign.
- **Confirmation:** a person confirms before it is sent (task 1.41).
- **Status:** on the Parked list in `docs/roadmap.md` ("Send an invoice to sign"), not built.

How a location signs is set with `change_settings` (the business) and `save_signing_choices` (a client or a location); see [customers-see.md](customers-see.md).

The use case behind signing is `recordDelivery`, input `deliveryInput` in `supabase/functions/_shared/core/orderInput.ts` (with `reason` and `comment`), rules in `supabase/functions/_shared/core/signing.ts` (`signingRules`, `questionOf`), permission and rules checked again in `public.record_delivery`.
