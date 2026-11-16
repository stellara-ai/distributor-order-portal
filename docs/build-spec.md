# Distributor Order Portal: Build Spec (v0.4)

Updated 15 Nov 2026. LAMO Distributor is the first business on the platform. The app is multi-tenant from day one so it can be sold to other distributors as a turnkey product.

Build order and phase gates are in `roadmap.md`. AI design principles are in `ai-first-design.md`.

## 1. Goal

Replace emailed order spreadsheets and manual invoice entry with a portal where customers order by tapping, typing or speaking, invoices are created automatically, and deliveries are confirmed against the invoice.

Priorities, in order: ease of use, automation and AI first, low running cost. Easy ordering is meant to benefit the business that buys the app.

## 2. Decisions made

- **Separate app, own database.** The app does not live inside Votel. Supabase is the single source of truth for orders, invoices and signatures.
- **TypeScript throughout.** Web app in Vue 3 (Vue Router, Pinia, Tailwind CSS); backend logic in Supabase Edge Functions; database rules in SQL.
- **Hosting.** Supabase hosts database, logins, file storage and backend functions. The web app is hosted separately (Cloudflare Pages, or Votel hosting if a test shows it works).
- **One app domain owned by Stellara,** each business on a subdomain. Chosen before the first user enrolls.
- **Login is invite-only by emailed code,** with a long sign-in period. PIN for shared tablets and passkeys come later.
- **Spanish and English from the first screen.** No text is typed directly into a screen.
- **Invoicing happens in the app.** The app always issues the invoice and its number. Accounting software is an optional downstream copy through a connector.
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

- **Business** (tenant): LAMO, later others. Own subdomain, logo, invoice layout, invoice number sequence, settings.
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

- **businesses:** name, subdomain, branding, invoice settings, next invoice number, cutoff time, autonomy level, accounting connector setting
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
- **invoices:** order, invoice number, totals, status, payment status, PDF file, revision number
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
7. Invoices list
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

**Invoice layout rule**

- A discount line appears only when an adjustment exists on that order.
- With no adjustment, the layout closes up: no blank row, no empty field, no wording that hints discounts are possible.
- The same rule applies to order history and confirmation emails.

**Print rules (starting point)**

- Print only confirmed orders
- Orders after cutoff queue for the next business day
- An edited order reprints, marked REVISED
- One print per invoice unless an admin reprints
- Alert the admin if the printer is offline

**Delivery**

- Paper mode: receiver signs paper; driver photographs the signed copy; photo attaches to the invoice.
- Electronic mode: receiver checks items, enters shortages, types name, signs. The record locks and a signed PDF is emailed to both sides.
- Any shortage flags the invoice for adjustment.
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

**How it works:** one-way push of customers, products and invoices; payment status is the only read-back; background queue with retries and a duplicate guard; mapping table to external records; the app's invoice number and unit prices are sent as-is; discounts sent only when present.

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
