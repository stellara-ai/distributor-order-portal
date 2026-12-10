# WhatsApp templates: drafts for the customers' notices

Drafted 2026-12-10 for the owner's review. Only `order_confirmed_invoice` and `order_delivered` are in
Meta yet, approved for LAMO before these drafts were written and taken into them as approved. Once a template is approved,
its row in `whatsapp-templates.md` says so and its text goes into `core/whatsapp.ts`; until then the
app sends that notice by the other ways only.

## How they reach Meta: the script

These drafts are the product's one set, for every business: the business's name is a blank and its
address is given when they are sent. `scripts/meta-templates.ts` reads this file and creates each
business's copies in its own WhatsApp account (Meta keeps templates per account), so the wording
approved here is the wording Meta gets (Meta's template API, `POST /{Messaging account id}/message_templates`,
Graph v25.0, the version Meta's dashboard showed on 2026-12-10).

- `check`: reads every draft and checks it against Meta's rules below. Nothing is sent. A test runs
  the same check, so a draft that breaks a rule fails the build.
- `status --business lamo`: what Meta holds in that business's account, each template's state and
  the reason for any refusal.
- `submit batch1 --business lamo --host portal.lamodistributor.com --yes` (or names, `batch2`,
  `all`): sends English and Spanish. Without `--yes` it only lists what it would send. A template
  already in that account, in that language, is skipped.
- Samples for the reviewers are made up and set in `scripts/metaTemplateDrafts.ts` by what each
  blank holds.
- It reads from the Mac's Keychain: the business's **Messaging account** ID (`meta-waba-<business>`) and
  a token, the business's own (`meta-token-<business>`) if there is one, else Stellara's
  (`meta-token-stellara`). The token is never printed or saved anywhere else.

**Whose key** (owner, 2026-12-10): Stellara's Meta app, "Stellara Wholesale Distributor", in Stellara
AI's portfolio, with one system user whose key reaches every business that grants Stellara access.
It works on a business's account only after Meta grants it advanced access (Stellara's business
verification, then App Review with a video of a template being created). Until then a business
gets a **stopgap** key made in its own portfolio, removed once Stellara's works:

1. developers.facebook.com → Create app, named for the business ("LAMO Templates (temporary)"), use
   case Connect with customers through WhatsApp only, the business's portfolio. Never open
   Customize: it adds a test number. No webhook: the number stays as Votel connected it.
2. business.facebook.com/settings, that portfolio → Users → System users → Add, Admin.
3. Assign assets: the app (Full control), the WhatsApp account and the Messaging account (Full
   control on each: Meta gives access to one, not the other).
4. Generate token: that app, expiry Never, `whatsapp_business_management` only. Meta ticks four by
   default; untick the rest, `whatsapp_business_messaging` above all (sending stays with Votel, and a
   key that never expires should not be able to send).
5. Copy the token, then type (do not paste, or the clipboard holds the command instead)
   `security add-generic-password -U -a "$USER" -s meta-token-<business> -w "$(pbpaste)"`. Check it:
   it starts `EAA` and runs about 200 characters. The prompt form (`-w` alone) lost the paste in
   VS Code's terminal on 2026-12-10.
6. The same with `-s meta-waba-<business>` and the **Messaging account's** ID (Settings → Accounts →
   Messaging accounts, the number after `selected_asset_id=`). Not the WhatsApp account's ID: Meta
   answers "This API is not supported for this WhatsApp Business Account" there (2026-12-10).
7. `status --business <business>` lists what is already in Meta, read-only.

## How each one is entered in Meta by hand

The other way, if the API is not used. In WhatsApp Manager → Message templates → Create template, once per language (English `en`, then
Spanish `es`, same name):

- **Category** Utility, type Default, the **name** as written below.
- **Body** exactly as written. Typing `{{` inserts the next blank. Give each blank the sample shown.
- **Button:** Visit website, the label shown, URL `https://{the business's app address}/{{1}}` (dynamic),
  sample `order/history?order=1057`.

Meta's rules these follow: no blank at the start or the end, never two blanks side by side, button
labels under 25 characters, nothing promotional (a utility template that sells is moved to
Marketing, which costs several times more and needs a separate yes from the person).

Samples are made up. A blank never holds a line break.

## Which first

**Batch 1** (18 templates, 1 to 18): what customers hear by default, and the reminders and favorites people turn on themselves.
**Batch 2** (12 templates, 19 to 30): off until the business turns them on (colleagues' orders, payments and credits, late deliveries, overdue invoices).

## Orders and invoices

**1. `order_confirmed_no_invoice`** (the business confirmed the order, no invoice yet)
Blanks: 1 order `1057`, 2 business `Sunrise Foods`, 3 day `Friday, Dec 12`. Button: See the order / Ver el pedido.

- EN: Your order {{1}} from {{2}} is confirmed for {{3}}.\n\nTap See the order below to open it in the app.
- ES: Su pedido {{1}} de {{2}} está confirmado para el {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**2. `order_confirmed_invoice`** (the business confirmed the order and issued its invoice; approved for LAMO 2026-12-10, before these drafts)
Blanks: 1 order `1057`, 2 business `Sunrise Foods`, 3 day `Friday, Dec 12`, 4 invoice `1203`. Button: See the order / Ver el pedido.

- EN: Your order {{1}} from {{2}} is confirmed for {{3}}. Invoice {{4}} is attached.\n\nTap See the order below to open it in the app.
- ES: Su pedido {{1}} de {{2}} está confirmado para el {{3}}. Adjuntamos la factura {{4}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**3. `order_delivered`** (the order was delivered, its invoice attached; approved for LAMO, before these drafts)
Blanks: 1 order `1057`, 2 location `Cocina Central`, 3 invoice `1203`. Button: See the order / Ver el pedido.

- EN: Your order {{1}} was delivered to {{2}}. Invoice {{3}} is attached.\n\nTap See the order below to open it in the app.
- ES: Su pedido {{1}} se entregó en {{2}}. Adjuntamos la factura {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**4. `invoice_corrected`** (the invoice was corrected)
Blanks: 1 order `1057`, 2 business, 3 invoice `1203`. Button: See the order / Ver el pedido.

- EN: The invoice for your order {{1}} was corrected by {{2}}. The new invoice is {{3}}.\n\nTap See the order below to open it in the app.
- ES: La factura de su pedido {{1}} fue corregida por {{2}}. La nueva factura es la {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**5. `invoice_replaced`** (an invoice voided and a new one issued in its place)
Blanks: 1 old invoice `1202`, 2 order, 3 business, 4 new invoice `1203`. Button: See the order / Ver el pedido.

- EN: Invoice {{1}} for your order {{2}} was voided by {{3}} and replaced by invoice {{4}}.\n\nTap See the order below to open it in the app.
- ES: La factura {{1}} de su pedido {{2}} fue anulada por {{3}} y reemplazada por la factura {{4}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**6. `invoice_revised`** (the invoice revised under the same number)
Blanks: 1 invoice, 2 order, 3 business. Button: See the order / Ver el pedido.

- EN: Invoice {{1}} for your order {{2}} was revised by {{3}}.\n\nTap See the order below to open it in the app.
- ES: La factura {{1}} de su pedido {{2}} fue revisada por {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**7. `invoice_voided`** (an invoice voided, not replaced yet)
Blanks: 1 invoice, 2 order, 3 business. Button: See the order / Ver el pedido.

- EN: Invoice {{1}} for your order {{2}} was voided by {{3}}.\n\nTap See the order below to open it in the app.
- ES: La factura {{1}} de su pedido {{2}} fue anulada por {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

## Signatures (to the person an invoice was signed in the name of)

**8. `signed_for_you`** (signed in their name on someone else's device)
Blanks: 1 invoice, 2 order, 3 location, 4 whose device `Luis Pérez`, 5 business. Button: See the order / Ver el pedido.

- EN: Invoice {{1}} for your order {{2}} ({{3}}) was signed in your name on {{4}}'s device. If it was not you, tell {{5}}.\n\nTap See the order below to see the signature.
- ES: La factura {{1}} de su pedido {{2}} ({{3}}) se firmó a su nombre en el equipo de {{4}}. Si no fue usted, avise a {{5}}.\n\nToque Ver el pedido abajo para ver la firma.

The email's version with the signed invoice attached goes on WhatsApp as this one: a template with a
document is not yet proven through Votel (`whatsapp.md`, 2026-12-08).

**9. `signed_by_you`** (they signed it themselves)
Blanks: 1 invoice, 2 order, 3 location, 4 business. Button: See the order / Ver el pedido.

- EN: You signed invoice {{1}} for your order {{2}} ({{3}}). If it was not you, tell {{4}}.\n\nTap See the order below to see your signature.
- ES: Usted firmó la factura {{1}} de su pedido {{2}} ({{3}}). Si no fue usted, avise a {{4}}.\n\nToque Ver el pedido abajo para ver su firma.

**10. `signed_by_other`** (told to the location's other people)
Blanks: 1 invoice, 2 order, 3 location, 4 signer `Ana Ruiz`, 5 whose device, 6 business. Button: See the order / Ver el pedido.

- EN: Invoice {{1}} for order {{2}} ({{3}}) was signed by {{4}} on {{5}}'s device. If something is wrong, tell {{6}}.\n\nTap See the order below to see the signature.
- ES: La factura {{1}} del pedido {{2}} ({{3}}) la firmó {{4}} en el equipo de {{5}}. Si algo no está bien, avise a {{6}}.\n\nToque Ver el pedido abajo para ver la firma.

## Reminders and favorites (only to people who turned them on)

**11. `order_reminder`** (their reminder to order)
Blanks: 1 location. Button: Order now / Pedir ahora.

- EN: This is the reminder you turned on: {{1}} has no order yet today.\n\nTap Order now below to open the app.
- ES: Este es el recordatorio que usted activó: {{1}} aún no tiene pedido hoy.\n\nToque Pedir ahora abajo para abrir la app.

Risk: Meta may call a reminder to order Marketing, as it nudges a purchase. Worded as the reminder
the person asked for, which is what makes it Utility; if Meta moves it anyway, it is your call
whether to keep it at the Marketing price.

**12. `favorite_ready`** (a favorite ready to check and send)
Blanks: 1 favorite `Weekday produce`, 2 location. Button: Check and send / Revisar y enviar.

- EN: Your favorite {{1}} for {{2}} is ready. Check it and send it.\n\nTap Check and send below to open it in the app.
- ES: Su favorito {{1}} para {{2}} está listo. Revíselo y envíelo.\n\nToque Revisar y enviar abajo para abrirlo en la app.

**13. `favorite_auto_on`** (a favorite now sends on its own)
Blanks: 1 favorite, 2 location, 3 time `7:00 AM`, 4 who set it `Ana Ruiz`. Button: Open / Abrir.

- EN: Your favorite {{1}} for {{2}} now sends on its own on its days at {{3}}, as {{4}} set it. If you already have an order for that day, we ask you first.\n\nTap Open below to see it or stop it.
- ES: Su favorito {{1}} para {{2}} ahora se envía solo en sus días a las {{3}}, como lo programó {{4}}. Si ya tiene un pedido para ese día, le preguntamos antes.\n\nToque Abrir abajo para verlo o detenerlo.

**14. `favorite_heads_up`** (before a favorite sends)
Blanks: 1 favorite, 2 location, 3 time, 4 delivery day. Button: Open / Abrir.

- EN: Your favorite {{1}} for {{2}} sends on its own at {{3}}, for delivery {{4}}.\n\nTap Open below to see it or stop it.
- ES: Su favorito {{1}} para {{2}} se envía solo a las {{3}}, para entregar el {{4}}.\n\nToque Abrir abajo para verlo o detenerlo.

**15. `favorite_held`** (held: the location already has an order that day)
Blanks: 1 location, 2 order, 3 day, 4 favorite. Button: Answer / Responder.

- EN: We noticed {{1}} already has order {{2}} for {{3}}, so your favorite {{4}} was not sent. Send it too? We wait until ordering closes.\n\nTap Answer below to choose.
- ES: Vimos que {{1}} ya tiene el pedido {{2}} para el {{3}}, así que su favorito {{4}} no se envió. ¿Lo envía también? Esperamos hasta el cierre de pedidos.\n\nToque Responder abajo para elegir.

**16. `favorite_held_changed`** (held: some of its products are no longer sold)
Blanks: 1 favorite, 2 location. Button: Answer / Responder.

- EN: Some products in your favorite {{1}} for {{2}} are no longer sold, so it was not sent. Check it and send it, or not. We wait until ordering closes.\n\nTap Answer below to choose.
- ES: Algunos productos de su favorito {{1}} para {{2}} ya no se venden, así que no se envió. Revíselo y envíelo, o no. Esperamos hasta el cierre de pedidos.\n\nToque Responder abajo para elegir.

**17. `favorite_held_person`** (held: the person who set it can no longer order there)
Blanks: 1 favorite, 2 location, 3 who set it. Button: Answer / Responder.

- EN: Your favorite {{1}} for {{2}} was not sent: {{3}}, who set it to send on its own, can no longer order there. Send it yourself? We wait until ordering closes.\n\nTap Answer below to choose.
- ES: Su favorito {{1}} para {{2}} no se envió: {{3}}, quien lo programó, ya no puede pedir allí. ¿Lo envía usted? Esperamos hasta el cierre de pedidos.\n\nToque Responder abajo para elegir.

**18. `favorite_not_sent`** (a favorite not sent; one template for all four reasons)
Blanks: 1 favorite, 2 location, 3 the reason, a sentence the app fills in the reader's language. Button: Open / Abrir.

- EN: Your favorite {{1}} for {{2}} was not sent. {{3}}\n\nTap Open below to see it.
- ES: Su favorito {{1}} para {{2}} no se envió. {{3}}\n\nToque Abrir abajo para verlo.

Reasons the app puts in blank 3: "Ordering for Friday, Dec 12 had already closed." / "Ordering closed
with no answer." / "Sunrise Foods has no delivery day open to order for." / "It was for Friday,
Dec 12." (and the same in Spanish).

## What colleagues at the same location did (batch 2)

**19. `colleague_ordered`**
Blanks: 1 order, 2 location, 3 day. Button: See the order / Ver el pedido.

- EN: Order {{1}} for {{2}} was sent for {{3}}.\n\nTap See the order below to open it in the app.
- ES: Se envió el pedido {{1}} de {{2}} para el {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**20. `colleague_changed`**
Blanks: 1 order, 2 location, 3 day. Button: See the order / Ver el pedido.

- EN: Order {{1}} for {{2}} on {{3}} was changed.\n\nTap See the order below to open it in the app.
- ES: Se cambió el pedido {{1}} de {{2}} del {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**21. `colleague_cancel_asked`**
Blanks: 1 order, 2 location, 3 day. Button: See the order / Ver el pedido.

- EN: Someone asked to cancel order {{1}} for {{2}} on {{3}}.\n\nTap See the order below to open it in the app.
- ES: Se pidió cancelar el pedido {{1}} de {{2}} del {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**22. `colleague_cancel_withdrawn`**
Blanks: 1 order, 2 location, 3 day. Button: See the order / Ver el pedido.

- EN: The request to cancel order {{1}} for {{2}} on {{3}} was withdrawn. The order goes out.\n\nTap See the order below to open it in the app.
- ES: Se retiró la solicitud de cancelar el pedido {{1}} de {{2}} del {{3}}. El pedido sale.\n\nToque Ver el pedido abajo para abrirlo en la app.

## Invoices and payments (batch 2)

**23. `invoice_taken_back`**
Blanks: 1 order, 2 business. Button: See the order / Ver el pedido.

- EN: The invoice for your order {{1}} was taken back by {{2}}. The order can change again.\n\nTap See the order below to open it in the app.
- ES: La factura de su pedido {{1}} fue retirada por {{2}}. El pedido puede cambiar otra vez.\n\nToque Ver el pedido abajo para abrirlo en la app.

**24. `payment_received`**
Blanks: 1 business, 2 invoice, 3 order. Button: See the order / Ver el pedido.

- EN: Payment received: {{1}} applied a payment to invoice {{2}} for your order {{3}}.\n\nTap See the order below to open it in the app.
- ES: Pago recibido: {{1}} aplicó un pago a la factura {{2}} de su pedido {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**25. `payment_taken_off`**
Blanks: 1 business, 2 invoice, 3 order. Button: See the order / Ver el pedido.

- EN: Payment taken off: {{1}} removed a payment from invoice {{2}} for your order {{3}}.\n\nTap See the order below to open it in the app.
- ES: Pago quitado: {{1}} quitó un pago de la factura {{2}} de su pedido {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**26. `credit_issued`**
Blanks: 1 business, 2 invoice, 3 order. Button: See the order / Ver el pedido.

- EN: Credit memo: {{1}} issued a credit on invoice {{2}} for your order {{3}}.\n\nTap See the order below to open it in the app.
- ES: Nota de crédito: {{1}} emitió una nota de crédito en la factura {{2}} de su pedido {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**27. `credit_voided`**
Blanks: 1 business, 2 invoice, 3 order. Button: See the order / Ver el pedido.

- EN: Credit voided: {{1}} voided a credit memo on invoice {{2}} for your order {{3}}.\n\nTap See the order below to open it in the app.
- ES: Crédito anulado: {{1}} anuló una nota de crédito de la factura {{2}} de su pedido {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

## What the clock tells (batch 2)

**28. `delivery_late`** (not delivered by the end of its day)
Blanks: 1 order, 2 day. Button: See the order / Ver el pedido.

- EN: Your order {{1}} for {{2}} has not been delivered yet.\n\nTap See the order below to open it in the app.
- ES: Su pedido {{1}} para el {{2}} aún no se ha entregado.\n\nToque Ver el pedido abajo para abrirlo en la app.

**29. `payment_overdue`** (to the client's billing contacts)
Blanks: 1 invoice, 2 business, 3 order, 4 location. Button: See the invoice / Ver la factura.

- EN: Invoice {{1}} from {{2}} for order {{3}} ({{4}}) is past due. If it is already paid, please disregard this message.\n\nTap See the invoice below to open it in the app.
- ES: La factura {{1}} de {{2}} del pedido {{3}} ({{4}}) está vencida. Si ya la pagó, ignore este mensaje.\n\nToque Ver la factura abajo para abrirla en la app.

**30. `payment_still_overdue`** (each week after)
Blanks: 1 invoice, 2 business, 3 order, 4 location. Button: See the invoice / Ver la factura.

- EN: Invoice {{1}} from {{2}} for order {{3}} ({{4}}) is still past due. If it is already paid, please disregard this message.\n\nTap See the invoice below to open it in the app.
- ES: La factura {{1}} de {{2}} del pedido {{3}} ({{4}}) sigue vencida. Si ya la pagó, ignore este mensaje.\n\nToque Ver la factura abajo para abrirla en la app.
