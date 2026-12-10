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

## How every one reads (owner, 2026-12-10)

Read on a phone, often on the road or at a delivery, so what matters comes first and nothing else
competes with it:

1. **A bold first line: what, when, where.** `*Order for Friday, Dec 12 - Cocina Central*` /
   `*Pedido para el viernes 12 de diciembre - Cocina Central*`, on every template about one order,
   drivers' and customers' alike. It is what the phone shows first. A day moved shows the new day.
   Not about an order yet (reminders, favorites): the same line names it and the location.
   "Pedido", never "orden", as on every screen.
2. **Then the news in a few words, its status word first:** Confirmed, Delivered, Canceled by…,
   New day, On hold, Past due. The order number follows; it is for looking it up, not for reading.
3. **Then the one thing to do,** only when there is one (Leave it off the truck, Check it and send
   it), and last a short line naming the button ("Tap See the order below…"). Meta needs it: without
   it, it refused these as "too many variables for its length" (2026-12-10).

WhatsApp shows text between asterisks in bold. Day and location stay two blanks, so the bold line
is in the message, not Meta's header (one blank, 60 characters at most).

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
**Approved** (10 templates, 31 to 40): new names for the ten approved before this pattern, which the app sends today.

## Orders and invoices

**1. `order_confirmed_no_invoice`** (the business confirmed the order, no invoice yet)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order `1057`, 4 business `Sunrise Foods`. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nConfirmed: order {{3}} from {{4}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nConfirmado: pedido {{3}} de {{4}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**2. `order_confirmed_invoice`** (confirmed, its invoice issued; approved for LAMO before, to edit)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order, 4 business, 5 invoice `1203`. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nConfirmed: order {{3}} from {{4}}. Invoice {{5}} attached.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nConfirmado: pedido {{3}} de {{4}}. Factura {{5}} adjunta.\n\nToque Ver el pedido abajo para abrirlo en la app.

**3. `order_delivered`** (delivered, its invoice attached; approved for LAMO before, to edit)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order, 4 invoice. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nDelivered: order {{3}}. Invoice {{4}} attached.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nEntregado: pedido {{3}}. Factura {{4}} adjunta.\n\nToque Ver el pedido abajo para abrirlo en la app.

**4. `invoice_corrected`** (the invoice was corrected)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 order, 5 invoice. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nInvoice corrected by {{3}}: order {{4}} now has invoice {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nFactura corregida por {{3}}: el pedido {{4}} ahora tiene la factura {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**5. `invoice_replaced`** (an invoice voided and a new one issued in its place)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 order, 5 new invoice `1203`, 6 old invoice `1202`. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nInvoice replaced by {{3}}: order {{4}} now has invoice {{5}}, in place of {{6}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nFactura reemplazada por {{3}}: el pedido {{4}} ahora tiene la factura {{5}}, en lugar de la {{6}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**6. `invoice_revised`** (the invoice revised under the same number)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 invoice, 5 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nInvoice revised by {{3}}: invoice {{4}} for order {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nFactura revisada por {{3}}: factura {{4}} del pedido {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**7. `invoice_voided`** (an invoice voided, not replaced yet)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 invoice, 5 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nInvoice voided by {{3}}: invoice {{4}} for order {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nFactura anulada por {{3}}: factura {{4}} del pedido {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

## Signatures (to the person an invoice was signed in the name of)

**8. `signed_for_you`** (signed in their name on someone else's device)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 whose device `Luis Pérez`, 4 invoice, 5 order, 6 business. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nSigned in your name on {{3}}'s device: invoice {{4}} for order {{5}}. Not you? Tell {{6}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nFirmado a su nombre en el equipo de {{3}}: factura {{4}} del pedido {{5}}. ¿No fue usted? Avise a {{6}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

The email's version with the signed invoice attached goes on WhatsApp as this one: a template with a
document is not yet proven through Votel (`whatsapp.md`, 2026-12-08).

**9. `signed_by_you`** (they signed it themselves)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 invoice, 4 order, 5 business. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nYou signed invoice {{3}} for order {{4}}. Not you? Tell {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nUsted firmó la factura {{3}} del pedido {{4}}. ¿No fue usted? Avise a {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**10. `signed_by_other`** (told to the location's other people)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 signer `Ana Ruiz`, 4 whose device, 5 invoice, 6 order, 7 business. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nSigned by {{3}} on {{4}}'s device: invoice {{5}} for order {{6}}. Something wrong? Tell {{7}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nFirmado por {{3}} en el equipo de {{4}}: factura {{5}} del pedido {{6}}. ¿Algo no está bien? Avise a {{7}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

## Reminders and favorites (only to people who turned them on)

Not about one order yet, so the bold line names the reminder or the favorite and the location.

**11. `order_reminder`** (their reminder to order)
Blanks: 1 location. Button: Order now / Pedir ahora.

- EN: *Reminder - {{1}}*\nNo order yet today. This is the reminder you turned on.\n\nTap Order now below to open the app.
- ES: *Recordatorio - {{1}}*\nAún no hay pedido hoy. Este es el recordatorio que usted activó.\n\nToque Pedir ahora abajo para abrir la app.

Risk: Meta may call a reminder to order Marketing, as it nudges a purchase. Worded as the reminder
the person asked for, which is what makes it Utility; if Meta moves it anyway, it is your call
whether to keep it at the Marketing price.

**12. `favorite_ready`** (a favorite ready to check and send)
Blanks: 1 favorite `Weekday produce`, 2 location. Button: Check and send / Revisar y enviar.

- EN: *Favorite {{1}} - {{2}}*\nReady: check it and send it.\n\nTap Check and send below to open it in the app.
- ES: *Favorito {{1}} - {{2}}*\nListo: revíselo y envíelo.\n\nToque Revisar y enviar abajo para abrirlo en la app.

**13. `favorite_auto_on`** (a favorite now sends on its own)
Blanks: 1 favorite `Weekday produce`, 2 location, 3 time `7:00 AM`, 4 who set it `Ana Ruiz`. Button: Open / Abrir.

- EN: *Favorite {{1}} - {{2}}*\nNow sends on its own on its days at {{3}}, as {{4}} set it. If you already have an order that day, we ask you first.\n\nTap Open below to see it or stop it.
- ES: *Favorito {{1}} - {{2}}*\nAhora se envía solo en sus días a las {{3}}, como lo programó {{4}}. Si ya tiene un pedido ese día, le preguntamos antes.\n\nToque Abrir abajo para verlo o detenerlo.

**14. `favorite_heads_up`** (before a favorite sends)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 favorite, 4 time. Button: Open / Abrir.

- EN: *Order for {{1}} - {{2}}*\nYour favorite {{3}} sends on its own at {{4}}.\n\nTap Open below to see it or stop it.
- ES: *Pedido para el {{1}} - {{2}}*\nSu favorito {{3}} se envía solo a las {{4}}.\n\nToque Abrir abajo para verlo o detenerlo.

**15. `favorite_held`** (held: the location already has an order that day)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 favorite, 4 order. Button: Answer / Responder.

- EN: *Order for {{1}} - {{2}}*\nOn hold: your favorite {{3}} was not sent, as order {{4}} is already in. Send it too? We wait until ordering closes.\n\nTap Answer below to choose.
- ES: *Pedido para el {{1}} - {{2}}*\nEn espera: su favorito {{3}} no se envió, porque ya está el pedido {{4}}. ¿Lo envía también? Esperamos hasta el cierre de pedidos.\n\nToque Responder abajo para elegir.

**16. `favorite_held_changed`** (held: some of its products are no longer sold)
Blanks: 1 favorite `Weekday produce`, 2 location. Button: Answer / Responder.

- EN: *Favorite {{1}} - {{2}}*\nOn hold: some products are no longer sold. Check it and send it, or not. We wait until ordering closes.\n\nTap Answer below to choose.
- ES: *Favorito {{1}} - {{2}}*\nEn espera: algunos productos ya no se venden. Revíselo y envíelo, o no. Esperamos hasta el cierre de pedidos.\n\nToque Responder abajo para elegir.

**17. `favorite_held_person`** (held: the person who set it can no longer order there)
Blanks: 1 favorite `Weekday produce`, 2 location, 3 who set it. Button: Answer / Responder.

- EN: *Favorite {{1}} - {{2}}*\nOn hold: {{3}}, who set it to send on its own, can no longer order there. Send it yourself? We wait until ordering closes.\n\nTap Answer below to choose.
- ES: *Favorito {{1}} - {{2}}*\nEn espera: {{3}}, quien lo programó, ya no puede pedir allí. ¿Lo envía usted? Esperamos hasta el cierre de pedidos.\n\nToque Responder abajo para elegir.

**18. `favorite_not_sent`** (a favorite not sent; one template for all four reasons)
Blanks: 1 favorite `Weekday produce`, 2 location, 3 the reason, a sentence the app fills in the reader's language. Button: Open / Abrir.

- EN: *Favorite {{1}} - {{2}}*\nNot sent. {{3}}\n\nTap Open below to see it.
- ES: *Favorito {{1}} - {{2}}*\nNo se envió. {{3}}\n\nToque Abrir abajo para verlo.

Reasons the app puts in blank 3: "Ordering for Friday, Dec 12 had already closed." / "Ordering closed
with no answer." / "Sunrise Foods has no delivery day open to order for." / "It was for Friday,
Dec 12." (and the same in Spanish).

## What colleagues at the same location did (batch 2)

**19. `colleague_ordered`** (a colleague sent an order)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nNew: order {{3}}, sent by someone at your location.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nNuevo: pedido {{3}}, enviado por alguien de su local.\n\nToque Ver el pedido abajo para abrirlo en la app.

**20. `colleague_changed`** (a colleague changed an order)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nChanged: order {{3}}, by someone at your location.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nCambiado: pedido {{3}}, por alguien de su local.\n\nToque Ver el pedido abajo para abrirlo en la app.

**21. `colleague_cancel_asked`** (a colleague asked to cancel an order)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nCancel asked: someone at your location asked to cancel order {{3}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nCancelación pedida: alguien de su local pidió cancelar el pedido {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**22. `colleague_cancel_withdrawn`** (a colleague withdrew a cancel request)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nCancel withdrawn: order {{3}} goes out.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nCancelación retirada: el pedido {{3}} sale.\n\nToque Ver el pedido abajo para abrirlo en la app.

## Invoices and payments (batch 2)

**23. `invoice_taken_back`** (the business took back an invoice)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nInvoice taken back by {{3}}: order {{4}} can change again.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nFactura retirada por {{3}}: el pedido {{4}} puede cambiar otra vez.\n\nToque Ver el pedido abajo para abrirlo en la app.

**24. `payment_received`** (a payment applied to an invoice)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 invoice, 5 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nPayment applied by {{3}}: invoice {{4}} for order {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nPago aplicado por {{3}}: factura {{4}} del pedido {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**25. `payment_taken_off`** (a payment taken off an invoice)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 invoice, 5 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nPayment taken off by {{3}}: invoice {{4}} for order {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nPago quitado por {{3}}: factura {{4}} del pedido {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**26. `credit_issued`** (a credit memo issued)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 invoice, 5 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nCredit issued by {{3}}: on invoice {{4}} for order {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nNota de crédito de {{3}}: en la factura {{4}} del pedido {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**27. `credit_voided`** (a credit memo voided)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 invoice, 5 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nCredit voided by {{3}}: on invoice {{4}} for order {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nNota de crédito anulada por {{3}}: en la factura {{4}} del pedido {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

## What the clock tells (batch 2)

**28. `delivery_late`** (not delivered by the end of its day)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nNot delivered yet: order {{3}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nAún no entregado: pedido {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**29. `payment_overdue`** (to the client's billing contacts)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 invoice, 4 business, 5 order. Button: See the invoice / Ver la factura.

- EN: *Order for {{1}} - {{2}}*\nPast due: invoice {{3}} from {{4}}, order {{5}}. Already paid? Please disregard this.\n\nTap See the invoice below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nVencida: factura {{3}} de {{4}}, pedido {{5}}. ¿Ya la pagó? Ignore este mensaje.\n\nToque Ver la factura abajo para abrirla en la app.

**30. `payment_still_overdue`** (each week after)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 invoice, 4 business, 5 order. Button: See the invoice / Ver la factura.

- EN: *Order for {{1}} - {{2}}*\nStill past due: invoice {{3}} from {{4}}, order {{5}}. Already paid? Please disregard this.\n\nTap See the invoice below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nSigue vencida: factura {{3}} de {{4}}, pedido {{5}}. ¿Ya la pagó? Ignore este mensaje.\n\nToque Ver la factura abajo para abrirla en la app.

## Replacing the ten approved before these drafts

The app sends the ten approved before these drafts today (`core/whatsapp.ts`), and the new wording
moves their blanks, so an edit in place would scramble live messages between Meta's approval and the
app's change. The new wording goes in under new names (`_v2`); the app moves to each once Meta
approves it, and the old one is then unused (deleted later, its row kept in the register).

**31. `driver_order_new_v2`** (drivers: a new order for today or tomorrow, with its items)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order, 4 items `6 Case Roma tomatoes · 2 Sack Yellow onions`. Button: See the load / Ver la carga.

- EN: *Order for {{1}} - {{2}}*\nNew: order {{3}}.\n\nItems: {{4}}.\n\nTap See the load below to see it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nNuevo: pedido {{3}}.\n\nProductos: {{4}}.\n\nToque Ver la carga abajo para verla en la app.

**32. `driver_order_changed_v2`** (drivers: what changed on the truck, and the order now)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order, 4 changes `Roma tomatoes: 6 → 8 · − Cilantro`, 5 items. Button: See the load / Ver la carga.

- EN: *Order for {{1}} - {{2}}*\nChanged: order {{3}}.\n\nWhat changed: {{4}}\n\nNow: {{5}}.\n\nTap See the load below to see it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nCambiado: pedido {{3}}.\n\nCambios: {{4}}\n\nAhora: {{5}}.\n\nToque Ver la carga abajo para verla en la app.

**33. `driver_order_canceled_v2`** (drivers: an order canceled)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the load / Ver la carga.

- EN: *Order for {{1}} - {{2}}*\nCanceled: order {{3}}. Leave it off the truck.\n\nTap See the load below to see it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nCancelado: pedido {{3}}. No lo cargue.\n\nToque Ver la carga abajo para verla en la app.

**34. `driver_delivery_moved_v2`** (drivers: an order's day moved; the bold line shows the new day)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order, 4 previous day `Thursday, Dec 11`. Button: See the load / Ver la carga.

- EN: *Order for {{1}} - {{2}}*\nNew day: order {{3}} was for {{4}}.\n\nTap See the load below to see it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nNuevo día: el pedido {{3}} era para el {{4}}.\n\nToque Ver la carga abajo para verla en la app.

**35. `driver_delivery_late_v2`** (drivers: not marked delivered by day's end)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the load / Ver la carga.

- EN: *Order for {{1}} - {{2}}*\nNot marked delivered: order {{3}}. Mark it in the app.\n\nTap See the load below to see it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nSin marcar como entregado: pedido {{3}}. Márquelo en la app.\n\nToque Ver la carga abajo para verla en la app.

**36. `order_canceled_by_office_v2`** (the business canceled the customer's order)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nCanceled by {{3}}: order {{4}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nCancelado por {{3}}: pedido {{4}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**37. `order_changed_by_office_v2`** (the business changed the customer's order)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nChanged by {{3}}: order {{4}}. Open it to see what changed.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nCambiado por {{3}}: pedido {{4}}. Ábralo para ver los cambios.\n\nToque Ver el pedido abajo para abrirlo en la app.

**38. `delivery_moved_v2`** (the order's day moved; the bold line shows the new day)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 business, 4 order, 5 previous day. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nNew day: {{3}} moved order {{4}} from {{5}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nNuevo día: {{3}} pasó el pedido {{4}} del {{5}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**39. `cancel_answered_v2`** (canceled, as the customer asked)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nCanceled, as you asked: order {{3}}.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nCancelado, como pidió: pedido {{3}}.\n\nToque Ver el pedido abajo para abrirlo en la app.

**40. `cancel_answered_kept_v2`** (could not be canceled; it still arrives)
Blanks: 1 day `Friday, Dec 12`, 2 location `Cocina Central`, 3 order. Button: See the order / Ver el pedido.

- EN: *Order for {{1}} - {{2}}*\nNot canceled: order {{3}} still arrives.\n\nTap See the order below to open it in the app.
- ES: *Pedido para el {{1}} - {{2}}*\nNo se canceló: el pedido {{3}} sigue llegando.\n\nToque Ver el pedido abajo para abrirlo en la app.
