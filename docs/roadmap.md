# Distributor Order Portal: Roadmap and Phase Gates (v2)

15 Nov 2026. This is the single source for build order. Feature detail is in `build-spec.md`. Task lists are in `build-plan.md`.

## How phases work

- Phases are gated by completion, not by date. A phase starts only when every exit check of the previous phase passes.
- Each exit check is something that can be run or shown.
- Anything not listed in a phase is out of scope for that phase. New ideas go to the Parked list and are assigned to a later phase.
- A phase's scope can be cut to finish sooner. It is not extended.

## Phase 0: Before building

- LAMO's data received (see spec section 13)
- Voice test: 20 to 30 real recordings run through two or three speech services, with line accuracy counted. The result picks the service or defers voice.
- App domain chosen
- Web app hosting tested (Cloudflare Pages or Votel)

## Phase 1: Core ordering and invoicing

**Client target (recorded 19 Nov 2026).** LAMO's main hospital client group has formally asked for an electronic ordering portal by the beginning of 2027: all locations order electronically, see current prices for every product before submitting, and orders match invoices at delivery. Phase 1 covers this. The date is a target, not a gate. Phase 1 is therefore built in two parts, each with its own exit checks.

**Phase 1A (the client's request):** items 1 to 6, 9 to 11, 13a and 15 to 17 below. **Phase 1B (right after):** items 7, 8, 12, 13b, 14 and 18.

**Scope**

1. Foundation: businesses, clients, locations, roles, invite-only login by emailed code, row-level security, deploy pipeline, error tracking, backups on
2. Tool layer: every business action, setting and report is one validated, permission-checked function, declared once in the tool catalog
3. Spanish and English interface from translation files; user language setting; client document language
4. Catalog with both language names, price lists, loaded from LAMO's data
5. Alias table seeded from LAMO's history, with the admin alias screen
6. Ordering by tapping, with "reorder my usual"
7. Order assistant, typed: alias match first, AI for the rest, one clarifying question per unmatched phrase, learning from corrections
8. Voice pilot for the business's own users (reports and invoices), built switched off, then turned on for the owner and driver. Spoken client ordering is parked
9. Single pricing function and the adjustments table (empty)
10. Invoice PDF in LAMO's layout, numbering from a configurable starting number (shared or per client with a prefix), correction by void and replace or by revision as the business chooses
11. Orders inbox with cutoff and late-order approval, and print queue (admin clicks Print)
12. Admin chat screen
13. Audit log of every tool call (13a); AI run logging for the assistant (13b)
14. Accounting connector interface, tables and "none" adapter
15. MCP server, first class: an outside AI app (Claude Code first) signs in as a business user and reads and acts through the same tools; every change is prepared, then confirmed
16. Substitution: the office swaps a product before invoicing; a door substitution is recorded by correcting the invoice
17. The month's invoices for a client in one file, for the office to send
18. Monthly send automated by an n8n workflow over MCP

**Exit checks, phase 1A**

- A client user places an order by tapping, in English and in Spanish, and it produces a correct invoice PDF
- The office swaps a product on an order and the invoice shows the substitute at its own price
- An issued invoice is corrected by each method (void and replace; revise) and the balance is right after each
- The month's invoices for the client come out as one file whose total matches `billable_invoices`
- From Claude Code, signed in over MCP as a LAMO admin: a report question is answered, an invoice is voided only after the confirm step, and a setting is changed only after the confirm step; signed in as a user of another business, nothing of LAMO is visible
- Every screen displays fully in both languages with no missing text
- Invoice prices match the client's price list on a test set of real past orders
- Submitting the same order twice creates one order and one invoice
- A test proves a user of one business cannot read or write another business's data, and a client user cannot see the orders of a location outside their membership
- No secret key is present in the web app bundle or the repository
- A backup restore has been done once and the steps are written down
- The production-app-blueprint Definition of Done passes
- One real location has placed real orders through the portal for at least a week, alongside the existing process, with no invoice errors

**Exit checks, phase 1B**

- A client user places an order by typing in Spanish and it produces a correct draft; a phrase corrected on one order matches by itself on the next
- The assistant's fixed list of about 30 commands, in English and Spanish, each produces its expected tool and inputs; the admin chat changes data only through the confirm step
- With voice switched on for the owner, a spoken request for a report returns the right report, and a spoken request to create an invoice stops at the confirm step
- The n8n workflow sends one client's monthly invoices to the accountant and the client's billing contacts; totals match `billable_invoices`, and a rerun does not send twice

## Phase 2: Existing channels

**Scope:** emailed spreadsheets, text-message and WhatsApp orders feed the same intake pipeline; sender-to-location matching; duplicate protection across channels; QuickBooks Online adapter tested in an Intuit sandbox (moved from phase 5 by the owner, 2026-11-25, so receivables sync to QuickBooks from the start).

**Exit checks**

- A real emailed order sheet becomes a correct draft order without manual entry
- A text-message order from the texting customer becomes a correct draft order
- The same order sent by email and entered in the portal is flagged, not invoiced twice
- Unmatched or unclear items land in review, never on an invoice
- A WhatsApp order from a customer's own number becomes a correct draft order, and the customer gets the confirmation in the same WhatsApp chat

**Design note: orders by WhatsApp (owner, 2026-12-02).** One WhatsApp number per business, the one its texts use, both receives orders and sends notices; the customer keeps one chat with the business (decision of 2026-12-02). An order message goes through the same intake pipeline as email and texts: an AI reads it and **proposes** a draft order (customer and location matched from the sender's number, items matched to the catalog, quantities), and the app's own use cases commit it, with prices from the database; unclear lines go to review, never onto an invoice; the invoice follows from the order as for every other order. Two routes to compare when this is built: (a) Votel's AI agent reads the message and calls the app's tool; (b) a Votel workflow forwards the raw message to a Supabase function and the app's own AI reads it. Recommended: (b), so matching, prices and rules stay in one place and Votel is only the pipe; (a) only if Votel's agent clearly adds something. Only one of the two may answer the customer, never both. Replies within 24 hours of the customer's message are free-form; anything later is a Meta-approved template. Open with Votel support: forwarding each inbound WhatsApp message to the app, and sending an approved template from the app.

**Priority (owner, 2026-12-02): as soon as possible.** Orders by text message and WhatsApp, and messages the business sends to its drivers, are pulled ahead of the rest of phase 2.

**Who the business messages first (owner, 2026-12-02).** Text and WhatsApp messages **from** customers are taken as orders (the intake above), for texts exactly as for WhatsApp. Messages the business **starts**, by text or WhatsApp, go only to its drivers and its own staff. Customers keep getting their notices in the app and by email. This is configuration, not code: each event, audience (customer, office, driver) and channel (in app, email, push, text, WhatsApp) is a switch in the existing notification settings (`notification_defaults`, allowances and each person's choices), so a business can later turn texts or WhatsApp on for customers, or for more kinds of notices, without a rewrite. New businesses start with text and WhatsApp on only for drivers and staff.

**Before the app sends any WhatsApp message itself** (Meta's rules, `docs/votel/whatsapp.md`):
1. Consent that names WhatsApp: the opt-in wording today says "text messages" only; add WhatsApp to what is recorded and shown (the `/sms` page, Avisos, the first-login card), drivers included.
2. A Meta-approved template for each notice and language, categorized honestly (utility for orders and deliveries).
3. A payment method in Meta for the business (WhatsApp Manager, Payment configurations): every message the business starts is paid, to staff as to customers (about $0.0034 each in the US, unverified against Meta's rate card).
4. A way for the app to send an approved template through Votel (asked of Votel support), or Meta's own API from the server if Votel cannot.

Texts the business starts need the same in their own form: the driver's consent (recorded as for customers) and the business's texting registration approved.
- An invoice pushed to a QuickBooks sandbox company matches the app's invoice, and a retry does not duplicate it

## Phase 3: Delivery

**Scope:** driver screens, combined pick list, photo of signed paper copy, electronic signature toggle, shortage and substitution handling at the door, with credits (credit memo now, credit on the next invoice, or no credit) by the owner or an authorized driver in driver mode, confirmation emails, offline capture.

**Exit checks**

- The driver completes a real delivery in paper mode with the signed-copy photo attached to the invoice
- An electronic-signature delivery on the demo client locks the record and emails the signed PDF to both sides
- A recorded shortage leaves a credit decision pending; an authorized driver in driver mode issues a credit memo at the door, a credit on the next invoice shows a line linked to the earlier invoice, and the client's view never shows the credit screen
- A signature captured with no signal uploads once the phone reconnects

## Phase 4: Exceptions and autonomy

**Scope:** exception inbox, suggested orders from history, anomaly checks before sending, autonomy levels 2 and 3, auto-print.

**Exit checks**

- Measured match accuracy on real orders meets the threshold agreed with LAMO before level 2 is turned on
- A clean order confirms and prints with no one touching it
- An unusual quantity is stopped for review
- Printer-offline alert reaches the admin

## Phase 5: Second business

**Scope:** Votel sync, AI-assisted onboarding from uploaded files, per-business branding, product billing.

**Exit checks**

- A second business is onboarded from its own files without code changes
- Votel receives contacts and order events for one business and none from another

## Phase 6: Extended AI and access

**Scope:** MCP tools for client users; lower-friction confirmation for trusted actions; promotions and upsell, passkeys, PIN login for shared tablets, QuickBooks Desktop export.

Exit checks to be written when phase 5 closes.

## Parked

- Drivers' order notices by WhatsApp (owner, 2026-12-02): moved into phase 2 with "as soon as possible" priority; see "Who the business messages first" there.

New requests are recorded here with the phase they are assigned to. Nothing here is being built.

- Food traceability, FSMA 204 (owner's request, 2026-11-30): FDA's Food Traceability Rule (21 CFR Part 1 Subpart S) covers foods on its Food Traceability List (leafy greens, tomatoes, peppers, cucumbers, fresh herbs, melons, shell eggs, finfish, crustaceans, shellfish, soft cheeses and others). A distributor records, on receiving, the supplier's traceability lot code and who assigned it, with quantity, unit, product and date; assigns its own lot code only when the supplier is exempt and sent none (21 CFR 1.1345(b)), and otherwise never makes a new one (1.1320); passes the lot code on with each shipment, on the invoice line; and hands FDA a sortable spreadsheet of these records within 24 hours on request. Built as: a "On the Food Traceability List" switch per product (in the products screen, now); receiving, with the supplier's lot code or one the portal assigns; the lot code on each invoice line for a listed product, scanned or picked at loading; the FDA spreadsheet as an export. Agent tools: "receive 20 cases of romaine, lot 4471 from Farm X", "which clients got lot 4471?". Enforcement may not begin before July 20, 2028 (Congress, November 2025), and lot-level details may still change, so check the current rule before building. Why sooner: the owner wants to sell the portal as traceability compliant. Proposed phase: right after go-live, ahead of 2028.
- Spoken ordering for client users, with the test on 20 to 30 real recordings (former tasks 0.3 to 0.5). Proposed phase: after the voice pilot in 1B shows how well speech works for the business's own users.
- Notifications from the installed app (owner's direction, 2026-11-20): for clients, such as "your order was confirmed" or "delivered", and for the office, such as a new or late order. Includes an in-app "new order came in" cue on the office's open lists (owner, 2026-11-27: part of the notifications work, not the loading and feedback work). On iPhone they work only once the app is installed (task 1.45). Proposed phase: 2.
- Missed-order alert (owner, 2026-11-28): a location that usually orders by a set time on a weekday has not, so the office is flagged in-app, and later the chef is reminded. "Usually" is learned from the location's own order history (for example, ordered on that weekday in 3 of the last 4 weeks, at its typical time), never typed in per location. Office flag first; the chef's reminder by push and email, off by default and switched on per location; texts only once the business has its own registered number. Each location can skip a day or pause until a date; no alert on days without delivery; an alert only once the usual time plus a margin has passed and still before the cutoff. Each alert is recorded with whether an order followed within a few hours, so "orders recovered per week" is counted. Built as one feature with the chef's reminder before the cutoff (1B), so the two never nag the same chef twice. Agent tools: "Who hasn't ordered yet today?", "Pause reminders for Main Kitchen until Monday." About 1.5 days. Proposed phase: right after the notifications work.
- Notifications for drivers (owner, 2026-11-28): drivers have no bell today, since none of the ten events is for them. Candidates: a delivery moved, an order added to or taken off their day after they loaded, an order canceled on their route, a stop's time changed. Each a new event with its default channels (in-app and push), the bell placed in the driver's bar, and an agent tool ("anything changed on my route?"). Proposed phase: with the driver screens' next pass, after the notifications work.
- Swiping through the driver's pick list (owner, 2026-11-28): on the Load screen, a driver could swipe from product to product (or stop to stop) and tick each as loaded, one product filling the screen, using the same shared pager as the office's orders (`SwipePager`). A driver's own setting chooses how they load: the list as today (default) or one at a time with swipes. Plan: the setting kept per person on the device and in their preferences, so it follows them; the one-at-a-time view shows the product, its total and the split by stop, Loaded under the thumb, swipe left for the next unticked product; ticking still works offline with a device-made ID (phase 4). Agent tool: "show me one at a time". Proposed phase: with the driver screens' next pass, together with the driver's offline ticks.
- Swiping between the chef's upcoming orders (owner, 2026-11-28): with an order open, the chef could swipe to the next or previous upcoming order, with the same shared pager as the office's queue (`SwipePager`). Upcoming orders only, since they are few (two to five) and checked together for the week ahead; past orders stay list only, and finding one there wants search or date filters instead. Not built now because a chef usually opens one order, acts and leaves, and a stray swipe near Reorder, Edit or Cancel request could act on the wrong order; going back already keeps the last opened row chosen and in view. Revisit once real chefs use the app and show whether they move between upcoming orders. Proposed phase: after the first weeks with real chefs.
- Where the business's logo appears (owner's direction, 2026-11-21): it was taken off every top bar because it crowded them. Candidates are the sign-in screen, the installed app's icon and splash, printed invoices and emails. The logo stays in the business's brand settings. Proposed phase: with sign-in (1A).
- Adding a chef's request to the catalog (owner's direction, 2026-11-21): from a priced request, "Add to catalog…" opens a short product form filled in with what is known (names in both languages, unit, category, item code). The office prototype prices requests for one order only. When the office prices a request that is not a one-off, it can make it a catalog product there and then: it picks the category and the unit, and the price becomes the client's price or the list price (owner's direction, 2026-11-21). The same product form serves the catalog screen (item 4), where the office adds and changes products, categories and prices, and the price is entered on the cash-register keypad. Proposed phase: 1A, with the catalog screens.
- Device features for the driver's installed app: keeping the screen awake during a delivery, location as delivery proof, and the camera for the signed-copy photo, building on task 1.45. Proposed phase: 3, with the driver screens.
- Vendors and what each charges (owner's request, 2026-11-21): for the office only, the vendors a product is bought from and each vendor's price, so the business can see its cost and margin beside the price it sells at. Never shown to clients. AI first: the office uploads a vendor's price sheet as a PDF or spreadsheet, or hands it to an outside AI app over MCP; the AI matches each line to a product and proposes the new costs as a before-and-after list, and nothing changes until the office approves (the same flow as the supplier sheet in `docs/ai-first-design.md`). Every action is a tool in the catalog (item 2), so the screen, the admin chat and MCP use the same ones. Proposed phase: 2, after the catalog screens are in use.
- PDFs for imported invoices (owner, 2026-11-26): invoices imported from the business's history have no saved PDF, so only invoices made in the portal show an Invoice button to the client; the office still draws an imported one on screen. Making and keeping a PDF for each imported invoice belongs in onboarding or the business's setup screen, as an option chosen when the history is imported. Proposed phase: with onboarding and the settings page.
- The wait before an invoice is issued as a setting (owner's note, 2026-11-25): today Invoice waits two minutes for Undo, then the invoice is issued and prints by itself. An office in a hurry may want it at once, so the business could set the wait, including none, or the office could choose "Invoice now" on one order. With no wait there is no Undo, and a mistake is corrected by voiding or revising the invoice. Nothing changes until the owner decides. Proposed phase: the settings page.
- Product photos added by the business (owner's request, 2026-11-20): an optional photo per product, uploaded by the office on the catalog screen, never a stock picture. Also a bulk upload where the AI proposes which product each picture belongs to and the office confirms every match before clients see it. The ordering screens already show a photo when a product has one (built in the slice 1 prototype). Proposed phase: 2, with the office's catalog screens in use.

- The invoice from the order (owner's request, 2026-11-21): an open order that has been confirmed shows its invoice (number and PDF) on every office screen, desk and phone. Once delivered, it shows the signed invoice if it was signed at the door, and the invoice otherwise. The spec already creates the invoice on confirmation (build spec, "On confirmation, the app assigns the next invoice number, creates the PDF"), so this adds the way to reach it from the order. Proposed phase: 1A, with the invoice PDF (item 10) and, for the signed copy, the delivery screens.
- Late includes confirmed orders not delivered (owner's direction, 2026-11-21): an order past its delivery day with no delivery recorded is late even if confirmed. Comes with a "Mark delivered" action for the office (records the delivered time, with Undo like Confirm), alongside the driver's delivery and the signed invoice. Late confirmed orders join the late new ones at the top of Needs a look, with Mark delivered as their action, and count in its red late badge. Today only unconfirmed orders count as late. Proposed phase: with the delivery screens.
- Store apps through Capacitor (owner's request, 2026-11-22): if the app should be listed in the Apple App Store and Google Play, wrap the same built web app in Capacitor rather than rebuilding it (Flutter or React Native would be a rewrite). Same Vue code, components and look, plus native plugins (push notifications, camera, offline storage). Apple rejects apps that are only a website in a shell, so the store version needs native value such as push notifications for confirmed orders; Google Play also accepts the installable web app as a Trusted Web Activity. Until then, the installable web app (Add to Home Screen) is the way in. Keeps the door open: touch-first screens, printing and email on the server. Proposed phase: after phase 1, when store listings become a goal.
- Our own bookkeeping, alongside QuickBooks (owner's request, 2026-11-22): a long-term goal of keeping the business's books in the app (ledger, payments received, accounts receivable, reports an accountant accepts), while still syncing with QuickBooks for businesses that keep it. Built from QuickBooks' public behaviour and its documented Intuit APIs, not by reverse engineering the software, whose terms forbid it. The QuickBooks Online adapter (phase 2) and the Desktop export (phase 6) come first and teach what the books need. Bookkeeping is a product of its own, with accounting rules and possibly an accountant's review, so it gets its own spec before any build. Proposed phase: after phase 3, as its own project.
- QuickBooks-first receivables (owner's request, 2026-11-25): the money a distributor tracks every day, inside the app, while QuickBooks stays the books. Open balance per client and location, aging (current, 30, 60, 90+ days), a monthly statement per client, payments received (full and partial) applied to invoices, and credit memos counted in the balance. Every figure comes from the same report tools as the screens and MCP, and each payment and statement syncs to QuickBooks Online, or goes out in the Desktop export, so nobody enters an order or a payment twice. No ledger of its own: this is the first step toward "Our own bookkeeping" above, not that project. Why: the competitors reviewed on 2026-11-25 (Choco, Pepper, BlueCart) all sell AI ordering and payments, mostly to distributors with an ERP; small distributors who run on QuickBooks alone, Desktop included, are served least. Card and bank payments online come later and are not part of this. Proposed phase: 2, with the business dashboard, whose amount owed per client it supplies.
- Marketing for the business, run through Votel (owner's request, 2026-11-25): campaigns that reach clients outside the app, by SMS, WhatsApp and email, in English or Spanish. First uses: winning back a client who stopped buying a product or stopped ordering, with a one-tap reorder link; moving overstock or short-dated product to the clients who have bought it; and bringing new restaurants in through Votel funnels. The app sends order events and contacts to Votel (the one-way sync of phase 5); Votel holds the campaigns, consent and opt-outs, and the app never sends marketing itself. Offered as a managed service, so a business without a marketing person still runs campaigns. Why: Pepper and Choco both sell in-app promotions and campaign analytics (reviewed 2026-11-25); reaching clients on their own channels, in Spanish, done for them, is where this product can differ. In-app promotions stay with "Promotions and upsell" in phase 6. Proposed phase: 5, with the Votel sync, or sooner if the sync is moved up.
- Audit binder for institutional clients (owner's request, 2026-11-25): for hospitals, schools, nursing homes and similar clients, one place holding the records an inspector or an accreditation audit asks for: signed delivery receipts, delivery temperatures, lot numbers for recalls, and each product's allergen sheet. Filtered by location and date, and downloadable as one file. Client users see only the locations their membership lists, as everywhere. Temperatures and lots are recorded by the driver, so this follows the delivery screens. Why: institutional buyers asked for the portal in the first place (LAMO's hospital group), and records that build up over months are a strong reason for a client to stay with the business. Proposed phase: 3, with the delivery screens, or right after.
- Delivery notes per location and backup drivers (owner's request, 2026-11-25): each location keeps notes every driver sees (where to park, which door, who receives, a dock code), so a new or backup driver can run the route on the first day. A backup driver, such as a subcontractor, gets a limited driver login that shows only the deliveries assigned to them, on the same driver screen with the same signature and proof, and nothing else of the business. Why: at LAMO the owner drives and drivers are hard to keep; what a driver knows about the route should stay with the business, and the owner should be able to hand a route or a stop to someone else. Measured by the owner's hours on the truck and the days a new driver takes to run the route alone. Proposed phase: 3, with the driver screens.
- Send by courier (owner's request, 2026-11-25): for an emergency or overflow order that the truck cannot take, the office gets quotes from a courier service (Uber Direct or DoorDash Drive for small orders; Roadie, GoShare or Frayt for cases and bulk), books one, follows it, and the courier's proof of delivery is attached to the invoice. A chef may ask for a same-day delivery, which the office approves, and a rush fee can go on the invoice as its own line, as a business setting. Limits to settle first: keeping cold and frozen goods cold in an ordinary car, each service's size, weight and distance limits, and who is liable for damage or spoilage. Proposed phase: 3, after the driver screens, starting with one service.
- Spending against budget for institutional clients (owner's request, 2026-11-25): a client sets a budget per location and month, and its users see what they have spent against it, with a warning before an order would go over. Optional for the client, and an approval step for orders over a set amount can come with it. Read from the same report tools as every other figure. Why: the report an institution's finance team asks for, kept in the portal. Proposed phase: with the dashboard for clients, after the business dashboard is in use.
- Reminder before the cutoff (owner's choice, 2026-11-22, scored 22/25 against other chef nice-to-haves): when a location has not ordered for its next delivery day, its ordering users get a reminder ahead of the cutoff ("You haven't ordered for tomorrow. Send your usual?"), opening Your usual in one tap. Email first, push notifications when the app has them; each user can turn it off, and a business with no cutoff sets the reminder time. Low risk: at worst an unneeded reminder. Proposed phase: 1B.
- Standing order (owner's choice, 2026-11-22, scored 22/25): a location can repeat an order on chosen weekdays ("every Monday, my usual"). It starts as a draft prepared before the cutoff with a reminder to check and send, so nothing goes out unseen; sending on its own can come later as a per-location choice. Skips the business's non-delivery days, shows the next one coming, and can be paused. The strongest retention feature: the order happens even on the day the chef forgets. Proposed phase: 1B, after the reminder, which it builds on.
- Later chef nice-to-haves, in the order scored on 2026-11-22: par levels (keep N of a product; enter what is on the shelf, the app fills the difference; 20/25), delivery updates (on the truck, arrival time, shortages; 18/25, with the driver screens), ordering from a photo of a handwritten list (15/25, with voice ordering). Recipe-based ordering scored 11/25 then; it was reconsidered on 2026-11-25 and has its own entry below. Proposed phase: 2 or later.
- Ordering from recipes and servings (owner's request, 2026-11-25; replaces the 11/25 recipe idea above): a kitchen keeps its recipes in the portal, each ingredient per serving linked to a catalog product, with a trim or waste allowance. The chef picks recipes and servings for the coming days ("Tuesday: 180 chicken Marsala, 60 vegetarian lasagna"); the app works out the quantities, rounds them up to the product's pack size, and fills a draft order that the chef checks and sends, as everywhere. Recipes can be imported from PDFs or photos of recipe cards: the AI proposes the ingredients and their product matches, and the chef approves each line. Stock on hand is not needed for the first version; par levels, when they exist, can subtract it. Why it was reconsidered: the earlier score weighed recipe upkeep for restaurants whose menus change often. Institutional clients (hospitals, schools, nursing homes) run repeating cycle menus for a headcount they know ahead, so upkeep is light; and recipes in the portal keep a kitchen's ordering knowledge when its staff turn over, which ties the kitchen to the business. The business can also see a client's coming menus and stock for them. Proposed phase: after phase 3, piloted first with one institutional client's cycle menu.
- How far ahead a chef can order, as a business setting (owner's direction, 2026-11-23): today it is 60 days for every business, fixed in `core/delivery.ts`. It becomes one more field on the office's Delivery times screen. The half-hour steps for exact times and the three times of day stay fixed until a business asks to change them. Proposed phase: 5, when a second business shows what it needs.
- A menu for the chef's top bar (owner's direction, 2026-11-23): no burger menu while settings and Your orders are the only permanent icons beside the cart, as it would hide Your orders and save about 48 points. When a fourth permanent item arrives (invoices, sign out): first put settings, language and sign out behind one account icon at every width; then, if there are three or more places to go (Order, Your orders, Invoices), a bottom tab bar on phones and upright tablets, with the cart's badge on Order. Proposed phase: 1A, when the fourth item arrives.
- The office adds a product to an order (owner's direction, 2026-11-23), besides substituting one: the same choice of a catalog product or a written-in one. Proposed phase: 1A, with substitution (item 16, task 1.38).
- The invoice from the chef's order too (owner's direction, 2026-11-23): an invoiced order in Your orders opens its invoice, beside the office's (see "The invoice from the order" above). Proposed phase: 1A, with the invoice PDF (item 10).
- Cancel request (owner's direction, 2026-11-23): until an order is invoiced a chef asks the office to cancel it; the office accepts or keeps it. Proposed phase: 1A. Whether a client may cancel by itself, as a setting per client: proposed phase 5, when a client asks.
- Dashboard for the office and the business owner: one screen of the business's key numbers at a glance (owner's request, 2026-11-20). First numbers: today's orders, the amount owed per client, and the month's invoiced total. It reads from the same report tools as the screens and MCP (task 1.42), so its figures always match theirs, and follows the mobile-first rule. Proposed phase: 2, after phase 1 closes and real orders and invoices exist to show.
- Dashboard for clients (for example a hospital group seeing its own orders and amount owed). Only a possibility for now; the first dashboard is for the business side alone. Proposed phase: not before the business dashboard is in use, and only if the owner asks for it.
- Per-client go-live checklist (domain and DNS, Supabase allowed sign-in addresses, sender domain for email, branding, first admin user, Votel sub-account link). Proposed phase: 5, drafted when the first client is ready to go live.
- Extract the general lessons from `docs/proven-options.md`, `docs/platform-notes.md`, `docs/votel/` and `docs/hosting-test.md` into a reusable starting point for future apps, to live in the `stellara-ai/stellara-skills` repository (as a skill, a template, or both), so the same tests are not repeated. Proposed phase: after phase 1 closes, when the lessons have been proven on the real app.
- Named app configurations, to live in `stellara-ai/stellara-skills` as one skill with a chooser and one file per configuration. Draft names: Portal (web app with a Supabase backend; this app is its first example and `docs/proven-options.md` its evidence), Storefront (website with a Shopify backend), Site (marketing website on Votel with forms, funnels and CRM). Each holds: when to use it and when not, the stack with each choice's status, a starter scaffold, running cost and limits, a setup checklist, and the apps built on it. A configuration is called hardened only after a real app has shipped on it; until then it is labeled a draft. Proposed phase: after phase 1 closes, together with the lessons extraction.
- Passkey step-up spike: app-built WebAuthn per business domain, verified in an Edge Function, for unlocking driver mode and approving orders, with a PIN fallback (Supabase's built-in passkeys serve one domain per project). Proposed phase: before phase 3.
