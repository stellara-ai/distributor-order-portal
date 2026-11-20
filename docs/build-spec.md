# Distributor Order Portal: Build Spec (v0.5)

Updated 19 Nov 2026. LAMO Distributor is the first business on the platform. The app is multi-tenant from day one so it can be sold to other distributors as a turnkey product.

Build order and phase gates are in `roadmap.md`. AI design principles are in `ai-first-design.md`.

## 1. Goal

Replace emailed order spreadsheets and manual invoice entry with a portal where customers order by tapping, typing or speaking, invoices are created automatically, and deliveries are confirmed against the invoice.

Priorities, in order: ease of use, automation and AI first, low running cost. Easy ordering is meant to benefit the business that buys the app.

## 2. Decisions made

- **Separate app, own database.** The app does not live inside Votel. Supabase is the single source of truth for orders, invoices and signatures.
- **One shared Supabase project for every business.** Each client's hosted copy of the web app points to the same project; businesses are kept apart by `business_id` and row-level security and configured per business. A dedicated project for one client remains possible later, with the same code.
- **TypeScript throughout.** Web app in Vue 3 (Vue Router, Pinia, Tailwind CSS); backend logic in Supabase Edge Functions; database rules in SQL.
- **Hosting.** Supabase hosts database, logins, file storage and backend functions. The web app is hosted separately (Cloudflare Pages, or Votel hosting if a test shows it works).
- **Each business on its own domain** (for example `orders.<business domain>`), served by that business's copy of the web app in its Votel sub-account; the app identifies the business from the domain it is loaded on. Testing uses subdomains of `stellarasystems.com`. A business's domain is fixed before its first user enrolls a passkey.
- **One shared Stellara address** on a `stellarasystems.com` subdomain for what Supabase allows only once per project (the Site URL): the "Connect an app" consent page for outside AI apps, and the platform owner's screens.
- **Login is invite-only by emailed code,** with a long sign-in period. Supabase's own passkey sign-in is not used (one passkey domain per project). Passkeys come later as a step-up check built by the app, per business domain, for driver mode and approving orders, with a PIN fallback; to be proven in a spike before the phase that needs them. PIN for shared tablets comes later.
- **Spanish and English from the first screen.** No text is typed directly into a screen.
- **Invoicing happens in the app.** The app always issues the invoice and its number. Accounting software is an optional downstream copy through a connector.
- **Issued invoices are never edited.** A wrong invoice is voided and replaced under a new number ("Correct invoice"); partial corrections use credit memos. See section 8, "Correcting an issued invoice".
- **Pricing by client, with location override.** The five hospital locations share one price list; other clients can have their own.
- **Paper stays the official delivery record for now.** Electronic signature is a per-client setting, off by default, with a per-location override.
- **Signature is built into the app,** not DocuSign or Votel.
- **Website and app are separate.** A business's public website links to the app; the app is not embedded.
- **Votel sync is one-way,** from the app to Votel.
- **Core logic lives in the app,** not in n8n.
- **AI proposes, code commits.** Prices, totals, invoice numbers and permissions always come from code and the database.
- **Promotions are deferred,** with the pricing function and adjustments table built now.
- **Invoices never reveal that discounts exist unless one was applied.**

## 3. Still to confirm

- Does Olga record payments or send statements in QuickBooks?
- Does her accountant need the invoices in QuickBooks at year-end?
- Current invoice number sequence and a sample invoice.
- Printer model and how the yellow copy is produced.
- Daily order cutoff time and rules for changes after cutoff.
- How substitutions and unavailable items are handled today.
- What Cecilio's business does, to check it fits the same model.
- Whether Votel hosting can serve this kind of app.
- Document language per client (assumed English for the hospitals).
- Whether speech recognition handles the users' Cuban-accented Spanish. To be tested on 20 to 30 real recordings before voice is built.
- Whether Intuit requires an app review before production use of the QuickBooks Online API.

## 4. Structure

**Tenancy**

- **Business** (tenant): LAMO, later others. Own app domain, logo, invoice layout, invoice number sequence, settings.
- **Client:** a customer of the business. Holds a price list, delivery mode and document language.
- **Location:** belongs to a client. Delivery address, users, email recipients, optional overrides.
- **User:** belongs to a business (staff) or to a client location (customer). Has a language setting.

Every table carries the business ID. Database security rules restrict every query to the user's own business, and customer users to their own locations.

**Roles**

| Role | Can do |
|---|---|
| Business admin (Olga) | Catalog, price lists, aliases, clients, locations, users, orders, invoices, reprints, settings, admin chat |
| Driver (Cecilio) | Today's deliveries, pick list, photo of signed paper copy, on-screen signature capture |
| Client user (chef) | Order for own location, view own orders and invoices |
| Platform owner (Stellara) | Create and manage businesses |

## 5. Tables

- **business_domains:** business, host name (one or more per business; a host name belongs to one business). Used to pick the business from the address the app is loaded on.
- **businesses:** name, branding, invoice settings, next invoice number, next credit memo number, cutoff time, autonomy level, accounting connector setting
- **clients:** business, name, price list, delivery mode, document language
- **locations:** client, name, address, notification emails, optional price list and delivery-mode override
- **users / memberships:** user, business, role, location, language
- **products:** business, English name, Spanish name, unit, category, active
- **product_aliases:** business, optional client, phrase, language, product, source (seeded / chef correction / admin), times confirmed
- **price_lists** and **price_list_items**
- **intake_messages:** raw input (text, audio, later image or file), channel, sender, linked draft order
- **ai_runs:** task, input reference, output, confidence, model, cost, outcome (accepted / corrected)
- **orders:** business, location, placed by, status, source (tap / typed / voice), requested delivery date
- **order_items:** order, product, quantity, unit price at time of order, match source (tap / alias / AI), flagged
- **order_adjustments:** order, optional item, type, label, amount. Empty until promotions exist.
- **invoices:** order, invoice number, totals, status (draft / issued / void), payment status, PDF file, void reason, voided at, voided by, replaces invoice. Delivery status lives on the delivery records.
- **credit_memos:** business, invoice, credit memo number (own sequence per business), status (draft / issued / void), reason, totals, PDF file, requested by, approved by, source (office / driver / client request / assistant)
- **credit_memo_items:** credit memo, invoice line, quantity, unit price copied from the invoice line, reason (short / damaged / refused / price)
- **billable_invoices** (view): issued invoices only, excluding draft and void, with each invoice's issued credit memos and the amount still owed (invoice total minus issued credit memos). Every balance, report, monthly list and admin chat answer reads from it.
- **deliveries** and **delivery_items**
- **print_jobs**
- **audit_log**
- **sync_log** (Votel)
- **accounting_connections, external_refs, accounting_sync_queue**

Prices are copied onto the order line when the order is placed.

**Pricing function.** One server function prices every order and returns lines plus adjustments. Promotions later plug in here only.

## 6. Languages

**Screen text**

- All labels, buttons, instructions, error messages and emails come from translation files in the code, one per language, through a standard translation library.
- A missing translation fails the build check, so it cannot reach users.

**Business data**

- Products, categories and units carry an English and a Spanish name entered by the business.
- Aliases are stored with their language.

**Settings**

- Each user picks a language once; first visit follows the device language.
- Invoices, delivery documents and confirmation emails use the client's document language, not the reader's.
- The order assistant and voice accept Spanish, English or a mix regardless of the screen language.

**Quality:** Spanish text is reviewed by a native speaker familiar with local kitchen vocabulary before go-live. A third language later needs one more translation file and one more name per product.

## 7. Screens

**Client (phone first)**

1. Login by emailed code
2. Order by tapping: product list with quantity steppers, search, "reorder my usual"
3. Order assistant: one input where the user types or holds the mic (see section 8)
4. Order review, with matched lines, highlighted uncertain lines, and one suggestions slot
5. Order confirmation and order history with invoices

**Business admin**

1. Orders inbox, showing flagged lines
2. Order detail with edit and confirm
3. Print queue with Print and Reprint
4. Catalog and price lists, with both language names
5. Aliases: view, add, edit, remove; filter by client
6. Clients, locations and users
7. Invoices list, filterable by status, with "Correct invoice" on issued invoices
8. Admin chat, read-only: questions about orders, invoices and locations
9. Settings: cutoff time, delivery mode, languages, branding, accounting connection

**Driver**

1. Today's deliveries and the combined pick list
2. Delivery screen with check-off and received quantity
3. Paper mode: photo of the signed copy
4. Electronic mode: typed name plus signature box, then lock

## 8. Key flows

**Order assistant (typed or spoken)**

1. The user types or speaks an order in their own words, in Spanish, English or both. Examples: "lo de siempre y dos cajas más de leche", "10 whole milk, 5 wheat bread".
2. Spoken input is transcribed first, with the client's product names and aliases supplied as hints.
3. Each phrase is checked against the alias table for that client, then the business. Only unmatched phrases go to the AI model, which is limited to that client's catalog.
4. The draft appears on the review screen. Uncertain lines are highlighted with the closest choices.
5. For an unmatched phrase the assistant asks one short question with choices ("Did you mean A or B?"). The user taps one.
6. The user can keep adding or changing lines in the same thread ("add two more", "remove the bread").
7. Nothing is submitted until the user taps Send.

Scope limit: the assistant builds and changes the user's draft order and answers questions about their own location's orders. It is not a general chat.

**Learning**

- When a user picks or corrects a product, that phrase is saved as an alias for that client, including misheard spoken forms.
- If the user cannot tell, the order still sends with the line flagged; the admin's answer saves the alias.
- Aliases are seeded before go-live from past order sheets, the texting customer's messages and the admin's list of nicknames.
- The admin can review and remove any alias, so one wrong mapping does not repeat.

**Order to invoice**

1. Client user submits an order. A duplicate-submit guard stops the same order going in twice.
2. The order appears in the admin inbox and is confirmed by the admin or automatically, per the autonomy setting.
3. On confirmation, the app assigns the next invoice number, creates the PDF and adds a print job.
4. The driver's pick list updates.
5. If an accounting connector is on, the invoice joins the sync queue. Printing and delivery never wait on it.

**Correcting an issued invoice**

1. An issued invoice is never edited. Drafts can be edited freely.
2. For an invoice that is wrong as a whole, the admin taps "Correct invoice" and gives a short reason.
3. The app voids the invoice: it keeps its number, its status becomes Void, and the reason, who and when are recorded. Its lines and total are set to zero, and it shows a VOID stamp and "Replaced by N".
4. The original is kept twice: the issued PDF stays saved and is never replaced ("View original as issued"), and the audit log entry for the void holds a copy of the original lines and total.
5. The app copies the lines into a new editable draft, which is issued under the next invoice number and prints "Replaces invoice N".
6. A voided invoice counts as zero everywhere: balances, reports and monthly lists read only from `billable_invoices`. A test voids an invoice and checks it is absent and its replacement present.
7. With an accounting connector on, the void is sent as that system's own void (`voidInvoice`) and the replacement as a new invoice (`pushInvoice`). Both are safe to retry.
8. Shortages, damage, returns and single-line overcharges after issue use a credit memo linked to the invoice, not a void (see "Credits and credit memos"). Until credit memos can be issued (phase 3), the office uses "Correct invoice" for these too.

**Credits and credit memos**

*Core rules (tables and balance in phase 1; issuing in phase 3)*

- An issued invoice is never edited. A partial reduction after issue (short, damaged or refused lines, an overcharged line) is a credit memo linked to the invoice; a whole-invoice error is a void and replace.
- The client owes the invoice total minus its issued credit memos. `billable_invoices` computes this; nothing else does.
- A credit memo is never automatic. Problems are always recorded; the credit is a separate decision.
- The business decides money, never the client. Only business users issue credit memos, within the business's settings. A client can request a credit; it cannot issue one, unless the business turns on self-credit (off by default).
- Credit memos have their own number sequence per business, separate from invoice numbers, assigned atomically when issued.
- Credit memo prices come from the invoice line, never from a person or a model. A credit memo cannot exceed what is left on the line.
- Issued credit memos are locked like invoices: a wrong one is voided (kept, with a reason) and a new one issued.
- Credit memos follow the invoice layout rules and the client's document language. The signature and receiver's name from the delivery appear on the credit memo PDF.
- With an accounting connector on, an issued credit memo is pushed as that system's credit memo, linked to the invoice; safe to retry.

*Delivery scenarios and settings (phase 3; proposed defaults from the proof of concept, to be confirmed with LAMO when phase 3 is planned)*

Principles:

- **Two devices, one record.** The client's approved signers can open the delivery on their own phone (the PWA) and check and sign there, or sign on the driver's device. Either way it is the same delivery record.
- **Nothing is lost if nobody signs.** An unsigned delivery is recorded with proof (time, photo, location) and the invoice stays open until it is resolved.

| # | Scenario | Handling |
|---|---|---|
| 1 | Clean delivery | Client confirms everything and signs (own phone or driver's). Invoice: Delivered. |
| 2 | Client checks items on their own phone while the driver unloads | Driver taps Deliver; the client's approved signers get a notice and open the checklist in the PWA; the driver's screen updates live; client signs. |
| 3 | Short-loaded, known before the truck leaves | Warehouse marks the lines short at loading; the client sees the expected quantities, so nothing is a surprise at the door. Remaining items go on a backorder. |
| 4 | Short or damaged at the door, client accepts the rest | Client marks the lines and signs for what arrived. Business choice per setting: driver issues a credit now, the office decides later (default), or the missing items are redelivered on the same invoice. |
| 5 | Wrong item; driver offers a substitute | Client accepts or refuses the substitute line. A substitute at a different price needs the business's approval before it is final. |
| 6 | Client refuses the whole delivery (quality, temperature, late) | Driver records the refusal with reason and photo; goods return. Invoice: Refused, then the office voids and replaces it or reschedules. |
| 7 | Client refuses to sign at all (dispute, or no authorised person) | Driver records "unsigned" with proof (time, photo, location) and a note. Invoice stays open as Awaiting signature; the client can still sign later from the PWA within the signing window, or the office follows up. |
| 8 | Nobody on site (early-morning dock drop) | "Left at dock" with photo and location. Client's signers get a notice and confirm in the PWA later. Optional: treat as accepted after a set number of hours if nothing is reported. |
| 9 | Person present is not on the approved list | Allowed and flagged: they are added "at delivery" and the office is alerted. Business can instead block ad hoc signers. |
| 10 | Signed "received, not checked"; problem found later | Client reports problem lines from the PWA within the claim window. This creates a credit request for the office, not a credit. |
| 11 | Over-delivery or extra items | Client marks extras; driver takes them back, or the office adds them as a separate charge after approval. |
| 12 | Price disagreement at the door | Not the driver's call. Recorded as a note; client signs for the goods; the office resolves the price. |
| 13 | Partial delivery, rest later | Delivered lines are signed now; open lines stay on the invoice as "to deliver". The next delivery completes it; the invoice closes when everything is delivered or credited. |
| 14 | Paper copy signed (current LAMO practice) | Mark "signed on paper", optional photo of the signed copy. |

Delivery statuses (on the delivery record, separate from the invoice status): Out for delivery, Delivered, Delivered with problems, Partially delivered, Awaiting signature, Refused. "Delivered with problems" carries a credit decision: pending (default), credited, redeliver, or no credit.

Settings per business, overridable per client:

| Setting | Options | Proposed default for LAMO |
|---|---|---|
| Where signing happens | Driver's device · client's own device · either | Either |
| Client signs later from the PWA | Off · on, within N hours | On, 24 hours |
| Ad hoc signers (not on the approved list) | Block · allow and alert office | Allow and alert |
| Line checking | Optional · required (for example hospitals) | Optional; required per client |
| Credit at delivery | Never at the door (office decides) · driver/member may issue · admin only | Driver may issue; default off |
| Credit draft for the office | None · draft credit created for approval | Draft for approval |
| Client may request a credit | Off · on, within claim window N hours | On, 24 hours |
| Client may self-credit | Off · on up to $X per delivery | Off |
| Unsigned delivery | Not allowed · allowed with photo and location | Allowed with proof |
| Auto-accept if client does not respond | Off · after N hours | Off |
| Partial delivery | Keep open lines to redeliver · credit them · office decides | Office decides |
| Refused delivery | Hold for office · void and replace | Hold for office |
| Proof required on problems | None · photo · photo and location | Photo |

Further rules:

- **Draft credits.** When the office decides later, the system prepares a draft credit memo from the recorded problems and waits for approval; nothing is issued without it.
- **One-time links for client signers.** When the driver taps Deliver, the client's approved signers get a one-time text link that opens the delivery in the PWA, with no password. Full client accounts stay optional, since dock staff change often.
- **Open invoices have a time limit.** An invoice awaiting signature or delivery raises an alert after a set number of days; the office then redelivers, credits or closes it.
- **The driver's device is always a fallback.** No signal at the dock, or a receiver without the app, never stops a delivery.
- **Customer view by default; driver mode on demand.** The delivery screen opens in customer view, even on the driver's phone: check items, choose who signs, sign; no money decisions, no prices beyond the delivery's totals, no other orders. Driver mode (issue a credit, record a refusal or an unsigned delivery, change the signer list, reprint) needs an unlock the receiver cannot pass: a passkey step-up on the business's domain, or a short personal PIN. It locks again after a short idle time and whenever the delivery screen is left. Still to decide (owner): exactly which actions need driver mode, and the idle time.

*AI credits in the field (phase 6, with the other assistant write actions)*

A driver or other business user can ask the assistant, typed or spoken, "apply a credit of two cases for the bananas on order 1002". The assistant turns it into a proposed `issue_credit_memo` call (order, lines, quantities, reason; prices and totals from the invoice, never the model), shows a plain summary ("Credit 2 cases of Bananas, $49.00, on order 1002"), and one tap confirms it. Code then checks the user's role and the business's credit setting, issues the credit memo, and records who asked, by voice or text, and who confirmed. Confirm-every-change is the default. Client users never get this tool; a client's `request_credit` creates a request for the office, not a credit.

**Invoice PDF layout (phase 1; proven in the proof of concept, reuse `invoicePdf.ts` as is)**

- Top left: logo, then business name, address, email, phone.
- Top right: "Invoice", and a box with Date, Ship Date, Invoice #.
- Bill To and Ship To boxes, each with name and address.
- Table: Quantity, Item Code, Description, Price Each, Amount.
- Bottom row: delivery signature on the left, Total on the right.
- Two labelled copies in one PDF.

*Auto-fit by line count (automatic, no setting):*

- Up to 31 lines: normal size (9 pt text, 12 pt rows).
- 32 to 47 lines: still one page. The Bill To and Ship To boxes shorten and the rows tighten, down to 7 pt text on 8.4 pt rows, matching LAMO's own long invoices. 47 is the longest invoice in LAMO's August 2026 samples.
- More than 47 lines: pages continue at the tightest size, each repeating the header and address boxes, with "Continued on next page"; the last page carries the Total and signature. "Page 1 of 2" per copy. Capped at 10 pages per copy.

*Settings per business (stored and applied in phase 1; the settings screen comes later):*

- On or off: business name, address, email, phone, Date, Ship Date, copy labels, page numbers.
- Columns and their order, from Quantity, Item Code, Description, Unit, Price Each, Amount. Description is always shown and takes the remaining width.
- Table lines: between columns (default), full grid, or none.
- Colour or black and white.
- To add later: line item font size; optional Subtotal, Tax (rate), Shipping charge; optional header fields P.O. Number, Terms, Rep, Via, F.O.B., Project, as on LAMO's current invoices. A Discount row is never a layout setting: it follows the invoice layout rule below.
- Invalid or missing settings fall back to the defaults; a typo never breaks an invoice.

**Invoice layout rule**

- A discount line appears only when an adjustment exists on that order.
- With no adjustment, the layout closes up: no blank row, no empty field, no wording that hints discounts are possible.
- The same rule applies to order history and confirmation emails.

**Print rules (starting point)**

- Print only confirmed orders
- Orders after cutoff queue for the next business day
- A corrected invoice prints under its new number, marked "Replaces invoice N"
- One print per invoice unless an admin reprints
- Alert the admin if the printer is offline

**Delivery**

- Paper mode: receiver signs paper; driver photographs the signed copy; photo attaches to the invoice.
- Electronic mode: receiver checks items, enters shortages, types name, signs. The record locks and a signed PDF is emailed to both sides.
- Any shortage is recorded on the delivery and leaves a credit decision pending; a credit memo is never automatic (see "Credits and credit memos").
- Works without signal and uploads on reconnect.

**Admin chat**

- The admin's question goes to a backend function; the AI model chooses from read-only tools; code checks permissions and returns the answer.
- It cannot change data in its first version.

## 9. Votel sync (one-way, optional per business)

- Each business maps to its own Votel sub-account
- Clients, locations and users are pushed as contacts, tagged by client and location, with language
- Events pushed: order placed (with items and quantities), invoice created, delivered, with a PDF link
- Votel handles notifications, follow-ups and marketing campaigns
- Marketing opt-outs stay in Votel
- Exact fields and API calls to be worked out against the Votel docs

## 10. Promotions and upsell (deferred)

**Built now:** the pricing function, the adjustments table with the conditional discount line, item-level events to Votel.

**Built later:** promotion rules (codes, volume thresholds, dated specials) scoped per client or location; one nudge at most per order; supplier specials targeted at locations that buy the item; Votel campaign links that open a draft order.

**Rules:** opt-in per client; the business approves every promotion; AI never creates a discount; a client sees only offers that apply to them.

## 11. Accounting connector

**Principle:** the app issues every invoice. The connector copies it afterwards. If it is off or failing, nothing else is affected.

**Interface:** `syncCustomer`, `syncProduct`, `pushInvoice`, `updateInvoice`, `voidInvoice`, `fetchPaymentStatus`.

| Adapter | Status |
|---|---|
| None | Default, built first |
| QuickBooks Online | Built and tested in an Intuit sandbox in a later phase. Not offered before then. |
| QuickBooks Desktop export | Later. Import file on demand. |

**How it works:** one-way push of customers, products and invoices; payment status is the only read-back; background queue with retries and a duplicate guard; mapping table to external records; the app's invoice number and unit prices are sent as-is; discounts sent only when present. Issued invoices are not updated in place: a corrected invoice is sent as a void of the old one plus a new invoice. In QuickBooks Online a void keeps the invoice and zeroes its amounts and quantities (Intuit API reference, checked 19 Nov 2026); QuickBooks Desktop to be checked when that adapter is built.

**QuickBooks Online (checked against Intuit docs 15 Nov 2026)**

- OAuth 2.0 sign-in by the business owner. Access tokens last one hour; refresh tokens expire after 100 days unused, so a background refresh keeps the connection alive.
- Intuit's Builder tier is free: calls that create or update records are unmetered; read calls are capped at 500,000 a month.
- Client maps to customer, location to sub-customer.

## 12. Stack and running cost (checked 15 Nov 2026)

| Piece | Choice | Monthly cost |
|---|---|---|
| Database, logins, storage, backend functions | Supabase Pro | $25 |
| Web app hosting | Cloudflare Pages free tier, or Votel hosting | $0 to $9 |
| Voice transcription | Per use | under a cent per order |
| AI matching and chat | Per use | small, not yet priced |
| Auto-print | PrintNode Essential | $9, optional |
| QuickBooks Online API | Intuit Builder tier | $0 |
| Email, SMS, CRM | Votel | already paid |

Supabase Pro includes daily backups kept seven days. Point-in-time recovery is a $100 a month add-on, not taken at the start, so a worst-case restore loses up to a day.

**Keys:** only Supabase's publishable key is in the browser. All other keys sit in Supabase's secrets store for backend functions. Per-business QuickBooks tokens are stored encrypted in the database. Nothing in the repository.

## 13. Needed from LAMO

- Sample invoice (PDF or photo of both copies)
- Product list with units, in English and Spanish where both are used
- Current price list or lists
- List of clients, locations, and who orders at each
- Past order sheets and text orders, and Olga's list of product nicknames
- 20 to 30 short recordings of real orders spoken by the actual users
- Answers to the open items in section 3
