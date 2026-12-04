# Sign an invoice

## What it does

Records a signature on an issued invoice, and whether the order was delivered. Delivered is always said by the person signing. A signature alone never makes an order delivered.

## Who may

- **The office and drivers** (`deliveries.record`), on the business's own device, handed to whoever signs.
- **The customer's people** (`deliveries.sign`), on their own phone or computer, at the locations they may open, where the business lets customers sign (Settings, off by default, and a client may differ).

## Rules

- Only an invoice issued in the app, for an order not yet delivered or canceled, can be signed.
- The person signing answers **Did everything arrive?** with one of:
  - **Everything arrived**: the order is delivered.
  - **Check the items**: each line is ticked, or marked short, damaged or refused. The order is delivered, with any problems recorded.
  - **Can't check now**: the order is delivered, not checked. The office is told.
  - **Not delivered yet**: the invoice is signed and the order waits for its delivery to be recorded. Before the delivery day this answer comes first.
- Who signs:
  - On the customer's own device: the person signed in, or someone else allowed to sign at that location.
  - On the business's device: someone on the location's list, or a full name typed in. A new name is added to the location and the office is told. Their email may be given with it (optional), so they are told too; without one the office's note says they cannot be.
- An invoice is signed before delivery once. After that it is only marked delivered (see [mark-delivered.md](mark-delivered.md)). A customer can record the arrival themselves from the delivery day.
- A signature counts for the invoice issued now. When that invoice is voided or revised, its signature stays with it, and the new one is signed again. The Void sheet says who signed.
- The signature, the time and the answer cannot be changed once saved. The invoice itself never changes: the signed copy is drawn beside the one issued.

## What follows

- A signed copy of the invoice is kept, with the signature and what was said (for example, "Received with problems").
- The order's history shows **Signed**, or **Signed, all received**, **Signed, with problems**, or **Signed, not checked**.
- The office is told of every signature. The customer is told the order was delivered, unless the answer was **Not delivered yet**.
- **The person named is always told.** Whoever is named as the signer hears of it every time, even when they signed themselves on their own device, so nobody signs in their name without them knowing. Signed by someone else (chosen from the list, or on the office's or driver's device): "Invoice 83 signed in your name · order 1081", naming whose device it was. Signed themselves: "You signed invoice 83 · order 1081… If it was not you, tell the business." Either opens the order, with the invoice and the signature. It is sent in the app, by email and by push; a contact without an account gets it by email, with the signed invoice attached (no sign-in needed). On for every business; the office turns it off in Settings → Notices ("Tell the person who signs"), and a location may differ, on its client's page. A contact with no email on file cannot be told.
- Signing as yourself on your own device tells you nothing.

## Steps on screen

### English

1. Open the order and tap **Sign**. A driver taps **Sign now** at the stop. A customer taps **Sign** on the order.
2. Read the invoice if needed, then answer **Did everything arrive?**: **Everything arrived**, **Check the items**, **Can't check now** or **Not delivered yet**.
3. With **Check the items**, tick what came, or say what happened to a line, then tap **Continue**.
4. Under **Who is signing?**, choose the person, or type a full name under **Someone else**. For a new name, add their email if you have it.
5. Sign in the box, check the name and the answer, and tap **Save**. It cannot be changed after.

### Español

1. Abra el pedido y toque **Firmar**. El repartidor toca **Firmar ahora** en la parada. El cliente toca **Firmar** en el pedido.
2. Lea la factura si hace falta y responda **¿Llegó todo?**: **Llegó todo**, **Revisar productos**, **No puedo revisar** o **Aún no ha llegado**.
3. Con **Revisar productos**, marque lo que llegó o diga qué pasó con un producto, y toque **Seguir**.
4. En **¿Quién firma?**, elija a la persona o escriba el nombre completo en **Otra persona**. Si es un nombre nuevo, agregue su correo si lo tiene.
5. Firme en el recuadro, revise el nombre y la respuesta, y toque **Guardar**. Después no se puede cambiar.

## Tools for agents

A signature has to be drawn by the person signing, on a screen. An agent never signs and never makes a signature. What an agent does around signing:

### `get_signing_status` (read)

- **Told to the model:** "Whether an order's invoice can be signed, who signed it and when, the answer given (delivered, with problems, not checked, or not delivered yet), and whether the order is delivered. Use it to answer 'did they sign?' or 'was it delivered?'."
- **Input:** `{ reference: string }`, an order number.
- **Permission:** anyone who may open the order (the office, drivers, and the customer's people at that location). Row-level security decides.
- **Confirmation:** none, it only reads.

### `send_to_sign` (write, proposed, not built)

- **Told to the model:** "Asks the customer to sign an invoice on their own phone: sends the person who placed the order, or one named, a link to the signing screen."
- **Input:** `{ reference: string, to?: contactId }`.
- **Permission:** `deliveries.record`; only where the business lets customers sign.
- **Confirmation:** a person confirms before it is sent (task 1.41).
- **Status:** on the Parked list in `docs/roadmap.md` ("Send an invoice to sign"), not built.

The use case behind signing is `recordDelivery`, input `deliveryInput` in `supabase/functions/_shared/core/orderInput.ts`, permission checked again in `public.record_delivery`.
