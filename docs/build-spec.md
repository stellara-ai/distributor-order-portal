# Distributor Order Portal: Build Spec (v0.8)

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
- **Issued invoices are never changed without keeping the original.** Each business chooses its correction method: void and replace under a new number (default), revise under the same number with every earlier version kept, or ask each time. Changing a confirmed order's lines is a correction too. Partial corrections use credit memos. See section 8, "Correcting an issued invoice".
- **Invoice numbering is set per business.** The admin sets the starting number at go-live, and chooses one sequence for all clients or one per client. A per-client sequence always carries the client's prefix (for example HIA-1001), so no two invoices of a business share a number.
- **Every action, setting and report is a tool, and MCP is first class.** Each is declared once in the tool catalog and used by the screens, the assistant, the admin chat and outside AI apps over MCP, with the caller's permissions. From phase 1A a business user can direct the app from an AI app such as Claude Code; every change is prepared, then confirmed.
- **Monthly statements are sent by a workflow outside the app.** The app builds each client's monthly statement from its own billing data; an n8n workflow, signed in over MCP with read access, fetches it and sends it to the business's accountant and the client's billing contacts.
- **Each distributor is its own business.** Cecilio's business has the same model as LAMO's and is onboarded as a separate business with its own clients.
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

- Does Olga record payments in QuickBooks Desktop? (She uses QuickBooks Desktop; whether she enters the checks is still to confirm, 2026-12-06. See `payments-spec.md`.)
- Does her accountant need the invoices in QuickBooks at year-end?
- LAMO's starting invoice number at go-live, and whether it uses one sequence or one per client.
- Printer model.
- LAMO's cutoff time and delivery days (there is no cutoff today; orders are delivered the next day).
- How substitutions and unavailable items are handled today.
- Names and email addresses of LAMO's accountant and of each hospital's billing contact, for monthly statements.
- Whether speech recognition handles the users' Cuban-accented Spanish. To be tested on 20 to 30 real recordings before voice is built.
- Whether Intuit requires an app review before production use of the QuickBooks Online API.

## 4. Structure

**Tenancy**

- **Business** (tenant): LAMO, Cecilio's business, later others. Own app domain, logo, invoice layout, invoice numbering, accountant contact, settings.
- **Client:** a customer of the business. Holds a price list, delivery mode, document language (English by default), billing contacts and, with per-client numbering, an invoice prefix. A client can be one organization with many locations: LAMO's hospital group is one client with five locations.
- **Location:** belongs to a client. Own name, delivery address, users, email recipients, contacts (the people the business deals with there), approved signers, optional overrides.
- **User:** belongs to a business (staff) or to a client location (customer). Has a language setting.

Every table carries the business ID. Database security rules restrict every query to the user's own business, and client users to the locations their membership lists: one, several, or all of their client's.

**Roles**

| Role | Can do |
|---|---|
| Business admin (Olga) | Catalog, price lists, aliases, clients, locations, users, orders, invoices, reprints, settings, admin chat |
| Driver | Today's deliveries, pick list, photo of signed paper copy, on-screen signature capture; credits at the door when the business allows it |
| Client user (chef) | Order for the locations their membership lists, and view those locations' orders and invoices. Only the business's office can list more than one location on a client user's membership; a client user cannot change it, and the server refuses an order for a location the membership does not list. Never sees credit tools or pending credit decisions, only issued documents |
| Platform owner (Stellara) | Create and manage businesses |

## 5. Tables

- **business_domains:** business, host name (one or more per business; a host name belongs to one business). Used to pick the business from the address the app is loaded on.
- **businesses:** name, branding, invoice settings, invoice numbering (starting number, shared or per client), next invoice number (shared mode), next credit memo number, correction method (void and replace / revise / ask each time), cutoff time, delivery days, delivery times offered (morning, afternoon, evening and exact time, each on or off with its hours), credit settings, accountant contact, default document language, autonomy level, accounting connector setting
- **clients:** business, name, price list, delivery mode, document language, billing contacts, invoice prefix and next invoice number (per-client mode)
- **locations:** client, name, address, notification emails, optional price list and delivery-mode override
- **location_contacts:** location, name, role (orders / receives / billing), email, phone, approved signer (yes or no), added at delivery (yes or no)
- **users / memberships:** user, business, role, location, language, phone (optional; entered by the office when it invites the person. Where a person has no phone or email, the office reaches them through their location's ordering contact, and the screen says so)
- **products:** business, English name, Spanish name, unit, category, active
- **product_aliases:** business, optional client, phrase, language, product, source (seeded / chef correction / admin), times confirmed
- **price_lists** and **price_list_items**
- **intake_messages:** raw input (text, audio, later image or file), channel, sender, linked draft order
- **ai_runs:** task, input reference, output, confidence, model, prompt version, cost, response time, outcome (accepted / corrected / rejected by the schema check)
- **orders:** business, location, placed by, status, delivered at (set when the driver or the office marks the order delivered, or the invoice is signed), source (tap / typed / voice), requested delivery date, requested delivery time (optional: a time of day with the hours it was offered, or an exact time), placed after cutoff, late approval (approved by, when), note to the office, revision (raised by every change to the order), last changed by the client (by, when), and the order as first sent, kept when the client changes it
- **order_items:** order, product, quantity, unit price at time of order, match source (tap / alias / AI), flagged, substitutes (the line it replaces), written-in description (for a substitute or request that is not in the catalog, unpriced until the office prices it)
- **order_adjustments:** order, optional item, type, label, amount. Empty until promotions exist.
- **invoices:** order, location, invoice number, totals, status (draft / issued / void), current revision number, payment status, PDF file, void reason, voided at, voided by, replaces invoice. Delivery status lives on the delivery records.
- **invoice_items:** invoice, product, description as printed, quantity, unit price, amount, the order line it came from (if any), the line it substitutes (if any). An invoice has its own lines, copied from the order at confirmation: a substitution makes them differ from the order, a void zeroes them, a revision replaces them.
- **invoice_revisions:** invoice, revision number, copy of the lines and totals, PDF file, reason, who, when. Every issued version is kept; only the latest counts.
- **credit_memos:** business, invoice it credits, credit memo number (own sequence per business), status (draft / issued / void), memo, totals, PDF file, applied to (the credited invoice, or the client's next invoice), issued by, source (office / driver / client request / assistant)
- **credit_memo_items:** credit memo, invoice line, quantity, unit price copied from the invoice line, reason (short / damaged / refused / price)
- **billable_invoices** (view): issued invoices only, excluding draft and void, at their latest revision, with the credit memos applied to each and the amount still owed (invoice total minus applied credit memos). Every balance, report, statement and admin chat answer reads from it.
- **monthly_statements:** business, client, month, invoices included, credit memos included, total owed, PDF file, built at. Rebuilt on request; never edited by hand.
- **deliveries** and **delivery_items**
- **print_jobs**
- **order_confirmations:** business, order, confirmed by, confirmed at, undone at (when taken back inside the Undo window), the invoice and revision it produced. One row for every press of Confirm, so the order shows how many times it was confirmed, by whom and when, and which invoice version each produced.
- **audit_log**
- **tool_confirmations:** business, user, tool, the validated input, the summary shown, the app it came through, expires at, confirmed at. Holds the prepared half of a two-step change until it is confirmed or expires; a confirmation can be used once.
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

- Each user picks a language once; first visit follows the device language. LAMO's users start in English; Spanish is one tap away.
- Invoices, credit memos, statements, delivery documents and confirmation emails use the client's document language, not the reader's. The default is English; a business can change it per client.
- The order assistant and voice accept Spanish, English or a mix regardless of the screen language.

**Quality:** Spanish text is reviewed by a native speaker familiar with local kitchen vocabulary before go-live. A third language later needs one more translation file and one more name per product.

## 7. Screens

**Client (phone first)**

1. Login by emailed code
2. Order by tapping: product list with quantity steppers, search, "reorder my usual"
3. Order assistant: one input where the user types or holds the mic (see section 8)
4. Order review, with matched lines, highlighted uncertain lines, one suggestions slot, the delivery day (the next six delivery days, or another date from a calendar) and, where the office offers it, the delivery time; a note to the office
5. Order confirmation and order history with invoices, with "Change order" on each order the office has not confirmed

**Business admin**

1. Orders inbox, showing flagged lines, orders the client changed and orders with a note from the chef
2. Order detail with edit and confirm, the chef's note, and what the client changed since sending
3. Print queue with Print and Reprint
4. Catalog and price lists, with both language names
5. Aliases: view, add, edit, remove; filter by client
6. Clients, locations and users
7. Invoices list, filterable by status, with "Void invoice" (or "Revise invoice") on issued invoices
8. Admin chat, read-only: questions about orders, invoices and locations
9. Late orders: approve for the earlier delivery day, or leave for the next one
10. Settings: invoice numbering, correction method (void and replace, revise, or ask each time; chosen when the business is set up, and changeable later), cutoff time and delivery days, delivery times offered, delivery mode, credit settings, copy labels, languages, branding, accountant and billing contacts, accounting connection

**Driver**

1. Today's deliveries and the combined pick list
2. Delivery screen with check-off and received quantity
3. Paper mode: photo of the signed copy
4. Electronic mode: typed name plus signature box, then lock
5. Driver mode (phase 3, if the business allows the driver to credit): the credit screen, reached by a quick unlock of the driver's own account; never shown in customer view

## 8. Key flows

**Order assistant (typed or spoken)**

1. The user types or speaks an order in their own words, in Spanish, English or both. Examples: "lo de siempre y dos cajas más de leche", "10 whole milk, 5 wheat bread".
2. Spoken input is transcribed first, with the client's product names and aliases supplied as hints.
3. Each phrase is checked against the alias table for that client, then the business. Only unmatched phrases go to the AI model, which is limited to that client's catalog.
4. The draft appears on the review screen. Uncertain lines are highlighted with the closest choices.
   - A phrase that fits more than one listed product ("tomatoes", "½ pint milk") is never guessed silently. The draft uses the product that location usually orders, highlighted, with the other choices one tap away. With no history for that location, the assistant asks.
   - A quantity in a unit the product is not sold in ("3 bags of tostadas") is highlighted for the user to confirm.
5. For an unmatched phrase the assistant asks one short question with choices ("Did you mean A or B?"). The user taps one. A phrase that matches nothing is not an error: the user picks from the list, or adds a "not listed" request, which goes to the office as a note and is never priced automatically.
6. The user can keep adding or changing lines in the same thread ("add two more", "remove the bread").
7. Nothing is submitted until the user taps Send.

Scope limit: the assistant builds and changes the user's draft order and answers questions about their own location's orders. It is not a general chat.

**Learning**

- When a user picks or corrects a product, that phrase is saved as an alias for that client, including misheard spoken forms.
- If the user cannot tell, the order still sends with the line flagged; the admin's answer saves the alias.
- Aliases are seeded before go-live from past order sheets, the texting customer's messages and the admin's list of nicknames.
- The admin can review and remove any alias, so one wrong mapping does not repeat.

**Order to invoice**

1. Client user submits an order. A duplicate-submit guard stops the same order going in twice. The requested delivery date defaults to the next delivery day if the order is placed before the business's cutoff time, and to the delivery day after that if it is placed after; the user can choose a later date, up to 60 days after the day the order is placed, on a day the business delivers. The server refuses any other day.
   - An order placed after the cutoff that asks for the earlier day goes to the admin as a late order. The admin approves it for that day or leaves it for the next one. Who approved and when is recorded.
   - Cutoff time and delivery days are business settings. A business with no cutoff sets none, and every order defaults to the next delivery day.
   - **Delivery time.** Where the office offers it, the user can also ask for a time: morning, afternoon, evening, or an exact time to the half hour within the office's hours. It is optional; an order starts on "Any time". Each time is switched on or off, with its hours, in one setting for the whole business. A business starts with every time off, and users then choose only the day.
   - The order keeps the hours it was offered, so a later change of the setting never changes a sent order. The server refuses a time the office no longer offers, and the user chooses again before sending; it is never dropped unseen.
   - **Changing a sent order.** Until the order is confirmed, any client user of its location can change it: products, quantities, requests, day, time and note. It stays one order with one number, and a new order being prepared waits untouched. A product already on the order keeps the price it was ordered at; one added takes its current price. A line the office has changed stays as the office left it. To cancel the whole order the client user sends a cancel request, which the admin accepts or refuses; until then the order cannot be changed by the client nor invoiced. A canceled order is kept, with status canceled. The business may also cancel a sent order itself (owner, 2026-12-02), saying why (out of stock, the customer called, a duplicate, or its own words): the customer is told with the reason, always (a business cannot turn that notice off), and so are the drivers. An order within its time to undo the invoice is undone first; an invoiced one is voided under the invoice rules.
   - When the chosen day already has an unconfirmed order, the user can add the new order to it. Quantities add up and the notes join; the day and time stay the sent order's, and the user checks the result before saving.
   - Every change raises the order's revision. A client's change, the office's line change and the office's Confirm each name the revision they were made from, and the server refuses one made from an older revision. A refused client gets the other changes merged with their own and checks before saving again; where both changed the same product, the client's own quantity stays unless the office changed that line. Once the order is confirmed, the client is told the changes were not saved. A refused office user is told the order changed and can open it. A retried save changes the order once.
2. The order appears in the admin inbox and is confirmed by the admin or automatically, per the autonomy setting.
   - On screen, confirming is called invoicing ("Invoice" / "Facturar", "Invoiced" / "Facturado"), for the office and the client, because it is what creates the invoice. "Confirm" in this spec and in the code means the same action.
   - **What the office sees.** The order shows the chef's note in full, and the inbox marks orders that have one until they are delivered. An order the client changed is marked as changed until it is confirmed; inside, it shows who last changed it, when, and each difference from how it was first sent.
   - **Substitution before invoicing.** The admin can replace a line with another product from the catalog, or with a written-in item. The order keeps what was asked for; the substitute line records what it replaces and takes its own catalog price. A written-in item has no price until the admin gives it one. An item without a price does not stop the invoice: it prints "To be priced" with no amount and adds nothing; at least one item must have a price. The admin can also add a product the same way without replacing one.
3. Confirming starts an Undo window of two minutes. A notice with Undo follows for a few seconds; after it, Undo stays on the order itself, and Ctrl+Z or ⌘Z takes back the latest. The server refuses an Undo after the window. When it closes, the app assigns the next invoice number, creates the PDF and adds a print job. An Undo inside the window uses no number and prints nothing; after it, the order is taken back only through its invoice ("Correcting an issued invoice").
4. The driver's pick list updates.
5. If an accounting connector is on, the invoice joins the sync queue. Printing and delivery never wait on it.

**Correcting an issued invoice**

Drafts can be edited freely. An issued invoice is never changed without keeping the original. For an invoice that is wrong as a whole, the admin taps "Void invoice N" ("Revise invoice N" under revise, "Void or revise invoice N" when the business asks each time) and gives a short reason; what happens next depends on the business's correction method setting. The button is always in its place on the order, faded until the order is invoiced.

An order shows one last action at most, never both: Cancel order before it is invoiced, Void invoice once it is. During the time to undo neither shows (Undo is in the bar). An invoiced order is never canceled as it stands: its invoice is voided first, and the server refuses otherwise. Voiding may cancel the order in the same step: "Also cancel the order" on the Void invoice sheet, with a cancel's reason, told to the customer and the driver as any cancel by the business (owner, 2026-12-03).

**A delivered order is final** (owner, 2026-12-03). Once it is signed in person, signed on paper or marked delivered, its invoice is not voided or revised, it is not canceled, nothing is added to it and its day does not move; the screens show none of these, and the server refuses them. A line sent without a price may still be priced, since no amount was agreed. Mistakes found after delivery wait for credit memos (phase 3). Deleting a whole transaction, if ever needed, will be its own owner-only tool, not part of the normal flow.

Changing a confirmed order before delivery (a line's quantity, a removal, a price, a substitution) is a correction of its invoice and follows the same setting. The screen says which will happen before saving ("This will replace invoice 1042" or "This will revise invoice 1042"); an issued invoice never changes silently. To the office and the client it is still the same order; the invoices behind it keep the history. A business that amends the paper invoice at the door chooses revise, so the copy in hand and the record carry the same number.

*Ask each time:* at each correction the admin chooses void and replace or revise, with the business's more frequent choice selected first; then the steps below apply.

*Void and replace (default):*

1. The app voids the invoice: it keeps its number, its status becomes Void, and the reason, who and when are recorded. It keeps its lines and total as issued, so it still shows what was billed, and counts as nothing anywhere (owner, 2026-12-03). Its copy to show is stamped VOID across the page, with the reason; the PDF as issued is kept beside it.
2. The original is kept twice: the issued PDF stays saved and is never replaced ("View original as issued"), and the audit log entry for the void holds a copy of the original lines and total.
3. The order goes back to To invoice as it stood before it was invoiced, with no prompt and no special mode; the person stays on it. It carries an "Invoice voided" tag, without a number, for good. Its lines may be fixed, and Invoice then issues it under the next number in the same sequence (shared or the client's own), printed "Replaces invoice N".
4. A voided invoice counts as zero everywhere: balances, reports and monthly lists read only from `billable_invoices`. A test voids an invoice and checks it is absent and its replacement present.
5. With an accounting connector on, the void is sent as that system's own void (`voidInvoice`) and the replacement as a new invoice (`pushInvoice`). Both are safe to retry.

*Revise under the same number:*

1. The current version is kept unchanged in `invoice_revisions`, with its PDF.
2. The order goes back to To invoice as with a void, its invoice still in force. Its lines may be fixed, and Invoice then issues the next revision of the same invoice number (1042, revision 2), printed marked REVISED.
3. Only the latest revision counts in `billable_invoices`; earlier ones stay viewable ("View revision 1").
4. With an accounting connector on, the revision is sent as an update of the same invoice (`updateInvoice`); safe to retry.

*Either method:* shortages, damage, returns and single-line overcharges after issue use a credit memo, not a correction (see "Credits and credit memos"). Until credit memos can be issued (phase 3), the office uses "Void invoice" (or "Revise invoice") for these before delivery; after delivery the order is final and they wait for credit memos.

**Credits and credit memos**

*Core rules (tables and balance in phase 1; issuing in phase 3)*

- A partial reduction after issue (short, damaged or refused lines, an overcharged line) is a credit memo linked to the invoice; a whole-invoice error is a correction (void and replace, or revise).
- A credit memo is never automatic. Problems are always recorded; the credit is a separate decision, with a memo explaining it.
- For each problem the business user chooses one of three outcomes:
  - **Credit memo now,** applied to the invoice it credits.
  - **Credit on the next invoice:** the credit memo is applied to the client's next invoice, which shows a credit line naming the credit memo and the earlier invoice, with a link to it.
  - **No credit:** the problem stays recorded with its memo, and nothing changes hands.
- Whether a credit memo is printed or shown to the receiver at the door is a business setting.
- The client owes each invoice's total minus the credit memos applied to it. `billable_invoices` computes this; nothing else does.
- The business decides money, never the client. Only business users issue credit memos: the owner, the driver at the door, or both, as the business sets it (LAMO: both). Clients never see or reach the credit screens or pending credit decisions; they see only issued documents. A client can request a credit if the business turns that on; it cannot issue one.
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
| 4 | Short or damaged at the door, client accepts the rest | Client marks the lines and signs for what arrived. Business choice per setting: an authorized driver or the owner credits now, on the next invoice, or not at all; the office decides later; or the missing items are redelivered on the same invoice. |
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
| Who may credit | No credits · owner/admin only · driver at the door · both | Both (current practice) |
| Credit outcomes offered | Any of: credit memo now · credit on the next invoice · no credit | All three |
| Credit memo shown or printed at the door | Off · on | To confirm with LAMO |
| Credit draft for the office | None · draft credit created for approval | Draft for approval |
| Client may request a credit | Off · on, within claim window N hours | On, 24 hours |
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
- **Customer view by default; driver mode on demand.** The delivery screen opens in customer view, even on the driver's phone: check items, choose who signs, sign; no money decisions, no prices beyond the delivery's totals, no other orders. Driver mode (issue a credit, record a refusal or an unsigned delivery, change the signer list, reprint) needs a quick unlock the receiver cannot pass: a passkey step-up (Face ID or fingerprint) on the business's domain, or a short personal PIN. It is not a second login: the driver stays on his own account, and driver mode offers only what his role and the business's settings already allow. It locks again after a short idle time and whenever the delivery screen is left. Still to decide (owner): exactly which actions need driver mode, and the idle time.

*AI credits in the field (phase 6, with the other assistant write actions)*

A driver or other business user can ask the assistant, typed or spoken, "apply a credit of two cases for the bananas on order 1002". The assistant turns it into a proposed `issue_credit_memo` call (order, lines, quantities, reason; prices and totals from the invoice, never the model), shows a plain summary ("Credit 2 cases of Bananas, $49.00, on order 1002"), and one tap confirms it. Code then checks the user's role and the business's credit setting, issues the credit memo, and records who asked, by voice or text, and who confirmed. Confirm-every-change is the default. Client users never get this tool; a client's `request_credit` creates a request for the office, not a credit.

**Invoice PDF layout (phase 1; adapted from the proof of concept's `invoicePdf.ts`, revised 2026-11-25)**

- Top left: business name, address, email, phone, with the logo beside them.
- Top right: "Invoice", and a box with Date, Ship Date, Invoice #.
- Bill To and Ship To boxes right under it, each with name and address, as tall as their text (up to four lines).
- Table: Quantity, Item Code, Description, Price Each, Amount.
- One slim bottom row: "Received by" on the left, blank to sign by hand or with the delivery signature; Total on the right.
- The date is the delivery day, so Date and Ship Date agree. Two products may share a name, so the unit follows the name when the Unit column is off.
- Removed lines do not print. An invoice waits until every line sent has a price.
- File name, the same everywhere (stored, emailed, saved from a browser) and the PDF's title: date, number, location, as in `2026-11-26_5_Coral_Gables_Hospital.pdf`, plus `_r2` for a revision and `_signed`, `_signed_before_delivery` or `_signed_on_paper` for a signed copy. Plain letters, digits, dashes and underscores only.
- Two copies in one PDF, printed as the same document twice. The copy labels ("Customer copy", "Merchant copy") can be turned on or off and their wording changed per business (off for LAMO, 2026-11-25); the print order and paper color decide who keeps which.

*Auto-fit by line count (automatic, no setting):*

- The lines get all the height the rest leaves and print as large as fits: 10 pt text up to about 36 lines, about 8 pt at 47 (the longest of LAMO's August 2026 samples), down to 7 pt on 8.4 pt rows at about 60.
- More lines continue on further pages, shared evenly, each page repeating the header and address boxes, with "Continued on next page"; the last page carries the Total and signature. "Page 1 of 2" per copy, only when there is more than one. Capped at 10 pages per copy.
- A four-line address or the copy labels leave room for a few lines less (about 56 on one page).

*Settings per business (stored and applied in phase 1; the settings screen comes later):*

- On or off: business name, address, email, phone, Date, Ship Date, copy labels, page numbers.
- Columns and their order, from Quantity, Item Code, Description, Unit, Price Each, Amount. Description is always shown and takes the remaining width.
- Table lines: between columns (default), full grid, or none.
- Color or black and white (black and white for LAMO, 2026-11-25).
- To add later: line item font size; optional Subtotal, Tax (rate), Shipping charge; optional header fields P.O. Number, Terms, Rep, Via, F.O.B., Project, as on LAMO's current invoices. A Discount row is never a layout setting: it follows the invoice layout rule below.
- Invalid or missing settings fall back to the defaults; a typo never breaks an invoice.

**Invoice layout rule**

- A discount line appears only when an adjustment exists on that order.
- With no adjustment, the layout closes up: no blank row, no empty field, no wording that hints discounts are possible.
- The same rule applies to order history and confirmation emails.
- A credit line on a later invoice ("Credit memo CM-12 for invoice 1042") is not a discount and is allowed; it appears only when a credit was applied to that invoice.

**Print rules (starting point)**

- Print only confirmed orders
- Orders print for their delivery day; late orders wait for the admin's decision
- A corrected invoice prints under its new number, marked "Replaces invoice N" (void and replace), or under the same number marked REVISED (revise)
- One print per invoice unless an admin reprints
- Alert the admin if the printer is offline

**Delivery**

- Paper mode: receiver signs paper; driver photographs the signed copy; photo attaches to the invoice.
- Electronic mode: receiver checks items, enters shortages, types name, signs. The record locks and a signed PDF is emailed to both sides.
- Any shortage is recorded on the delivery and leaves a credit decision pending; a credit memo is never automatic (see "Credits and credit memos").
- Unchecking a line asks why: short, damaged, refused, or substitution. For a substitution the user picks the substitute from the catalog or writes it in. A listed substitute is priced by the app from the catalog; a written-in one goes to the office and is never priced automatically. The money side follows the business's settings like any other problem (credit for the original line, charge for the substitute).
- Until the delivery screens exist, the office records a door substitution by correcting the invoice.
- Works without signal and uploads on reconnect.

**Admin chat**

- The admin's question goes to a backend function; the AI model chooses from read-only tools and their filters, never writing SQL; code checks permissions and returns the answer as the tool's data, shown by the app's own components.
- It cannot change data in its first version.

**Tools for every action, setting and report**

- Every business action, every setting and every report is a tool in the tool catalog, declared once with its input, its permissions and whether it reads or writes. Screens, the assistant (typed or spoken), the admin chat and outside AI apps over MCP all call the same tools, as the signed-in user.
- Reports include, at least: invoices by date range, by client, by location, by status, and by product ordered; amount owed per client; credit memos by date and client; a client's monthly statement. More are added as tools, not as one-off queries.
- Settings include every business setting in this spec (numbering, correction method, cutoff and delivery days, delivery times offered, credit settings, copy labels, languages, contacts), so a request like "don't allow any credits" or "void invoice 1042" maps to one tool.
- Phase 1A: the tools exist and the MCP server exposes them to outside AI apps signed in as a business user (Claude Code first), reading and changing. Phase 1B: the in-app admin chat and the voice pilot use the same tools. Later: tools for client users.
- **Changes are always two steps.** A write tool called by an AI app, the chat or voice first prepares: it validates the request, checks the role and returns a plain summary ("Void invoice 303120, $412.50, Coral Gables") with a confirmation id that expires. Nothing changes until confirm is called with that id; the role is checked again and the audit log records who, what, and through which app. Money-affecting changes need this at every autonomy level.
- **Voice** is an input to the same tools. It is built switched off per user, piloted with the business's own users for reports and invoices, and is not offered to client users until spoken ordering has been tested on real recordings.

**Monthly statement**

*Superseded on 2026-12-06 by `payments-spec.md` (payments, statements, billing contacts, opening balance): the app prepares and sends statements itself through the business's email route, on review or automatically, and records the payments against them. The steps below are kept for history.*

1. For each client and month, the app builds a statement from `billable_invoices`: issued invoices at their latest revision, the credit memos applied, and the total owed. Voided invoices are left out, with a note listing any that were voided and what replaced them. Built in the client's document language (English by default).
2. In phase 1A the office downloads this as one file (a cover list plus every invoice PDF) and sends it. In phase 1B an n8n workflow, signed in over MCP as a business user with read access, runs on a schedule, fetches each client's statement and its invoice PDFs, and emails them to the business's accountant and the client's billing contacts (for LAMO: the accountant and the hospital staff who pay).
3. The workflow only schedules and sends; the numbers come from the app. Sending is recorded so a rerun does not send twice.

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
| QuickBooks Desktop export | Later. A file of invoices (and credit memos) that the business imports into QuickBooks Desktop, on demand. LAMO uses QuickBooks Desktop. |

**How it works:** one-way push of customers, products and invoices; payment status is the only read-back; background queue with retries and a duplicate guard; mapping table to external records; the app's invoice number and unit prices are sent as-is; discounts sent only when present. A corrected invoice is sent as a void of the old one plus a new invoice (void and replace), or as an update of the same invoice (revise). In QuickBooks Online a void keeps the invoice and zeroes its amounts and quantities (Intuit API reference, checked 19 Nov 2026); QuickBooks Desktop to be checked when that adapter is built.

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
