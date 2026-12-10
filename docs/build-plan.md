# Build Plan

**Current phase:** 1A (core ordering and invoicing, the client's request)
**Current task (from 2026-12-09, night):** the MVP in the owner's order (roadmap, phase 1, "Order of work to the MVP"): (1) every WhatsApp template finalized, (2) signing in by text, with "Text me the code" or email, and every text's wording, (3) the customer extras, roadmap items 19 to 25, each switched on by the business per business and per location, (4) clean-up of the customer's ordering screen and the other screens. Before it: notifications and events, stages 1 to 7 in `events-plan.md`, with texts sending and notices going out at once (2026-12-09).

**Earlier task (from 2026-12-07, evening):** Notifications and events, stages 1 to 7 in `events-plan.md` (owner, 2026-12-07: before go-live). Before it: payments and statements, tasks P.1 to P.7 below, specified in `payments-spec.md` (agreed with the owner 2026-12-06). Then help for the whole app, tasks Q.1 to Q.3 below (owner, 2026-12-06: "write them soon"), then WhatsApp and SMS notifications, then UI fixes, which the owner counts as the MVP for LAMO's go-live (target 2026-12-12).

**Earlier status (kept for history):** the office prototype (slice 1, before 1.7; decided 2026-11-20). Status 2026-11-20: built on invented data and linked to the ordering prototype (the order table on desks, confirm and next on phones; inbox, order and Confirm); next, the owner tries both prototypes on a phone and a desk and corrects them. The owner tried the corrections of 2026-11-23 (delivery date and time, changing a sent order) on a phone and a desk. Built since and waiting for the owner to try: cancel request, substitute and add a product, one price needed to invoice, Invoiced and Delivered together, and the Laws of UX polish round of 2026-11-24 (office lists and flags, two-minute Undo, substitutions, the chef's screens, and the owner's answers after it). The pinned buttons on the order table are a trial. Left out of the round on purpose: O10 (with the invoice PDF), O13 and the phone number on Sent (each needs a business setting), product nicknames (task 1.16). Not yet done: watching one chef and one office person use it. Impeccable's finish review is done (2026-11-24): both reviewers scored every listed fix resolved, and `DESIGN.md` records the design system. Frontend migration B1 and B2 are done (2026-11-25). Next, in order (owner, 2026-11-25): the invoice PDF with view and print on invented data, signing it, then task 1.7. The invoice PDF, View and Print are built on invented data and merged (2026-11-25). Then, changed the same day: the database first, signing and printing after it. Migrations for 1.7, 1.8, 1.12, 1.17 and 1.25 are applied to the Supabase project, with tests of who sees what in `supabase/tests` (branch `database`); left out until used: aliases, intake messages, AI runs, adjustments. Not yet checked for 1.25: numbers under parallel confirmations, which come with the use cases. The import (1.13) is done: counts and totals match the source files to the cent, and a second run adds nothing. Sign-in (1.9) is built, merged and working with real codes (2026-11-25). Done: the sign-in screen, the guard on every screen, the `send-email` function, its six secrets, the Send Email hook, the email rate limit of 30 (set by the owner, not read back), the two first users, sign-ups off, and the sender `portal@` on the verified domain. The demo opens only with `?data=` in local and staging builds. Tested: the owner signed in twice with emailed codes; an uninvited address gets the same screen, Supabase refuses it, and no user is created; the owner's access was removed and restored, and while removed the database returned nothing and the screen said so after a refresh. Not run: asking for a new code while removed, which by design still works and opens an empty page. A code has gone only to the owner, not yet to the second user. The order screens read and write real data through use cases on the server (2026-11-25): the chef sends, changes and asks to cancel; the office prices, changes, adds and substitutes lines, moves the day, answers a cancel request, invoices and undoes; the database's clock issues the invoice with its number, keeps its PDF and prints it automatically; Print offers local printing and the business's printers. Tried by the owner on screen: send, change, price, add, Invoice, Undo, issuing, an email to a test inbox, and a send to the Brother whose paper is not confirmed. Not tried on screen: asking to cancel, taking it back, keeping and canceling, saving the delivery times, moving the day (only a late order offers it), the two warnings, the Epson. Not tested: two sends or two confirmations at the same instant with real calls, a wrong invoice's correction (not built), and the three older database test files were not rerun after the later migrations. Next: signing (decided 2026-11-25; the checks just listed are deferred by the owner), then removing a product from the order with one tap, on the review screen and in the order's drawer or panel (owner, 2026-11-25, only after signing), then the driver's screen, with deliveries and signing only (moved up by the owner, 2026-11-25), then the settings page, whose first part is Users (the office adds a person by name, email, role and locations, the app creates the sign-in with no password and no Supabase screen, and the office can remove them; owner, 2026-11-26), and which also turns signing on the business's device on or off, the driver's screen, and security and backup checks. Briefs: `design-brief-ordering.md`, and the office surface brief in `.impeccable/surfaces/`

Update the two lines above as work moves. Scope and exit checks for every phase are in `roadmap.md`. This file breaks the current phases into tasks. Later phases get their task lists when the previous phase closes.

Each task has a check. A task is done when the check has been run and passes.

## Phase 0: Before building

| # | Task | Owner | Check |
|---|---|---|---|
| 0.1 | Collect from LAMO: sample invoice, product list with units, price list, clients and locations with who orders | Kerwin | Files are in `inputs/` (kept out of git) |
| 0.2 | Collect past order sheets, text orders and Olga's product nicknames | Kerwin | Files are in `inputs/` |
| 0.3 | Collect 20 to 30 recordings of real spoken orders from actual users | Kerwin | Audio files in `inputs/recordings/`, each with the correct order written down |
| 0.4 | Voice test: run the recordings through two or three speech services with the product list as hints; count correct lines | Claude Code | A results table in `docs/decisions.md`, and a decision: which service, or voice deferred |
| 0.5 | Agree the voice accuracy threshold for phase 1 | Kerwin | Recorded in `docs/decisions.md` |
| 0.6 | Choose the production app domain model: one Stellara-owned domain with businesses on subdomains, or each client on its own domain. Testing uses subdomains of stellarasystems.com | Kerwin | Recorded in `docs/decisions.md`; spec section 2 updated to match. **Done 2026-11-19:** each business on its own domain; shared address on a stellarasystems.com subdomain |
| 0.7 | Hosting test: deploy a small Vue test app (separate test repo) to a Votel Website, and to Cloudflare Pages for comparison if wanted; confirm deep links, a custom subdomain and a second subdomain work | Claude Code | URLs load on a phone, a deep link survives refresh; choice recorded. **Done 2026-11-19 by the proof of concept:** Votel static hosting on a custom subdomain, a deep link loaded and refreshed on a phone, two subdomains on one build (`proven-options.md`, "Hosting and deployment", evidence dated 2026-11-15 and 2026-11-16). Cloudflare Pages not tried; Votel chosen |
| 0.8 | Create the Supabase project (Pro), a staging project, and note the regions | Kerwin | Project references recorded in `.env` files, not in git |
| 0.9 | Answer the open items in spec section 3 that block phase 1: invoice number sequence, cutoff time, document language | Kerwin | Recorded in `docs/decisions.md`. 2026-11-19: document language settled (English); numbering and cutoff are now settings, so what remains is LAMO's starting number, shared or per-client sequence, cutoff time and delivery days |

Phase 0 closes when every row passes or is explicitly deferred with a reason.

**Closed 2026-11-19.** Done: 0.1 and 0.2 (purchase order, three months of invoices, order sheets, emailed orders; text-message orders dropped), 0.6, 0.7, 0.9 (one sequence, no cutoff, seven delivery days, English documents; the starting number is set at go-live). Deferred: 0.3 to 0.5, with spoken client ordering, to the Parked list. Carried forward: 0.8, needed before task 1.7.

## Phase 1: Core ordering and invoicing

Build in this order. Each group ends with something that can be shown.

**Phase 1A** (build first) is built as three slices. Each ends with something a real user can try. Task numbers and checks are unchanged; the tables below stay grouped by subject.

| Slice | Ends with | Tasks, in order |
|---|---|---|
| 1. Order on a phone | A chef signs in on a phone, orders from the priced list and sends; the order appears in the office inbox, on staging | 1.2, 1.3, 1.4, then the design system and the ordering prototype (the design half of 1.19, on invented data, tried and corrected by the owner), then 1.7, 1.8, 1.9, 1.10, 1.12, 1.13, 1.14, 1.17, 1.18, 1.19, then 1.5, 1.6 (switch and setting), 1.11, 1.15, 1.45 |
| 2. Order to paper | The office confirms an order, swaps a product, and prints a correct invoice; corrects one each way; downloads the month's invoices | 1.25, 1.26, 1.38, 1.27, 1.28, 1.39 |
| 3. Direct it by AI, then harden | From Claude Code: reports, and changes that stop at the confirm step; then the pilot week | 1.30, 1.40, 1.41, 1.42, then 1.16 (seed only), 1.32 to 1.37 |

### P. Payments and statements (from 2026-12-07)

Spec: `payments-spec.md`. Each task ships on its own, in this order. Migrations are pushed only on the owner's "push it", the site uploaded only on "ship it".

**Status 2026-12-07:** P.1 to P.4 are on staging and checked there (a statement sent to a test inbox and a check recorded against it). P.5 and P.6 are built with their checks passing (type check, lint, 1,443 tests); their migrations (`20261207150000` to `20261207170000`) were pushed to staging on the owner's "push it" and `payments` and `statements` deployed on the owner's yes (2026-12-07), and `supabase/tests/payments.sql` passes there. The site waits for "ship it"; staging's opening balance is not set yet, so it sends no statement until it is. Left for later: the client page's own switches for receipts and balances (agents can set them), and a notice to office people when a payment is recorded.

| # | Task | Check |
|---|---|---|
| P.1 | Ledger: migration (payments, applications, reversals, statements, statement invoices, billing contacts, `invoice_balances` and `client_balances` views, `next_statement_number`, `payments` settings, permission `payments.manage` for Administrator and Billing, the `statements` bucket, the statement clock job), `core/payments.ts` (allocation oldest first, status, due dates, overdue in the business's time zone), use cases `recordPayment`, `applyCredit`, `reversePayment`, `setOpeningBalance`, void and revise returning applied money to credit | Unit tests for every rule in spec §4; use-case tests with permission refusals and retries; `supabase/tests/payments.sql` passes (RLS, over-application refused, concurrent applications, reversals, void and revision) |
| P.2 | Office status and recording: payment status on every invoice shown, More filters → Payment and the Unpaid view, export columns, Record payment sheet, payment page, Reverse, credit | Demo and staging at phone and desk width: record a payment against three invoices, short and over; reverse it; statuses follow |
| P.3 | Settings and clients: Business → Payments page (spec §7), billing contacts and terms on the client, client balance and aging | Each setting saves and is read back; a client's terms change its invoices' due dates |
| P.4 | Statements: prepare on request and by the clock, worker builds the combined PDF and spreadsheet, Payments screen (Owed, Statements, Payments), statement page, Send on review or automatically, email with attachment or link, record a payment against a statement, office notices; measure Votel's attachment size and count | A statement to a test inbox has the summary and every invoice in order; a retry sends nothing twice; recording its check marks every invoice Paid; next statement lists only what is still owed |
| P.5 | Opening balance screen and tool; Send refused until it is set | Invoices before the date settled except those listed as open; reversible |
| P.6 | Receipts to billing contacts; customer view of balances behind its setting (off by default) | Receipt email lists the invoices paid; a customer sees only its own location's balance, and nothing when off |
| P.7 | Help pages and agent tool sections (spec §13, §14), decisions, roadmap; type check, lint, tests, SQL tests; push and ship on the owner's word | All checks pass; help test finds every tool's page |

### Q. Help for the whole app (right after payments)

The app is AI-first: every use case is also a tool, and none is done until its help page has the tool section (owner, 2026-12-04 and 2026-12-06). The coverage table in `help/README.md` lists every use case the server offers and its page, or the page it waits for; `src/app/__tests__/helpCoverage.spec.ts` fails when a use case is missing from it, when a listed page lacks its use case or tool section, or when the count waiting grows. On 2026-12-06, 13 use cases had pages and 72 waited.

| # | Task | Check |
|---|---|---|
| Q.1 | Write every waiting page (format in `help/README.md`: what it does, who may, rules, what follows, steps on screen in English and Spanish with the screen's exact words, tool for agents), checked against the use case, its input schema and its permission; lower `MOST_WAITING` to 0 | The help test passes with nothing waiting; each page's steps followed on staging match the screen |
| Q.2 | In-app help screen: every page, in the person's language, only the tasks their role may do, searchable, and the page for the current screen one tap away (from the person's menu); the pages ship with the app from `docs/help/` | Demo and staging at phone and desk width, in both languages: a driver sees driving pages only; the page opened from a screen is that screen's |
| Q.3 | Agents read the same pages: the tool sections become tool descriptions in the catalog (task 1.30), and the MCP server (1.40) offers the pages as help | The catalog test fails when a tool has no page or a page names a tool that does not exist |

Before the pilot (task 1.37): the owner decides which system issues the pilot location's real invoices (see `decisions.md`, 2026-11-20).

**Phase 1B** (after 1A's exit checks pass): the rest of D, then F and I.

- D-lite is tasks 1.17 to 1.19: ordering by tapping. Tasks 1.20 to 1.24 (typed assistant) are 1B.
- In group C, task 1.16 seeds aliases from the reconciliation files in `inputs/`; its screen is 1B.
- Task 1.23 (spoken client ordering) is parked.

### A. Foundation

| # | Task | Check |
|---|---|---|
| 1.1 | Choose tooling from current docs (build tool, router, test runner, lint, translation library, validation library, PDF library that runs in Edge Functions). Scaffold the repo. Fill in the Commands section of `CLAUDE.md`. | App runs locally; lint, type check and an empty test run pass. **Done 2026-11-20** |
| 1.2 | Write the architecture note required by the blueprint skill, from the approved architecture review. Includes proving that an Edge Function can import a rule from `core/` | `docs/architecture.md` exists and is confirmed; a test shows the same `core/` rule running in the browser build and in an Edge Function. **Done 2026-11-20:** note confirmed by the owner; the rule (`money.ts`) is imported by the browser through the `@core` alias and its tests pass; shared files running in deployed Edge Functions was already proven in the proof of concept |
| 1.3 | CI pipeline: lint, type check, tests, build on every push | A failing test blocks the pipeline. **Done 2026-11-20:** a branch with a failing test stopped at the test step and did not build; the same workflow passed on `main` |
| 1.4 | Environments: local, staging, production, with validated environment variables | Missing variable fails at startup. **Done 2026-11-20 for the web app:** with a setting removed, the dev server and the build both stop and name it; a secret key in the publishable key's place is refused. The same check for the Edge Functions' secrets is added with the first function (task 1.9) |
| 1.5 | Error tracking and structured logging with a request ID | A test error appears in the tracker. **Done 2026-12-08:** Sentry, projects `order-portal-frontend` and `order-portal-server` (Stellara AI LLC). A test error thrown in the staging build arrived as ORDER-PORTAL-FRONTEND-1, and one sent by a deployed Edge Function through `reportProblem` as ORDER-PORTAL-SERVER-1, its 10-digit timestamp scrubbed to `[phone]`. Each project emails the owner on a high-priority issue (Sentry's default). Use cases log with a request ID. Not yet: source maps, so browser frames are minified. |
| 1.6 | Translation setup: English and Spanish files, language switch, build check for missing keys | Removing a Spanish key fails the build |
| 1.45 | Installable app: a manifest per business (name, icon and colors from its branding), icons, splash screen, full-screen display, and a service worker that keeps the app shell and the last catalog on the phone so it opens without a connection. An Install button in Settings: on Android and on Chrome or Edge on a computer it opens the browser's install prompt; on iPhone and iPad it shows the Share, then Add to Home Screen steps; it is hidden when the app runs installed | On staging over https: the app installs on an Android phone and an iPhone from the Settings button or its steps, opens full screen with the business's icon and name, and reopens with no connection showing the last catalog and the saved draft |

### B. Tenancy, roles and login

| # | Task | Check |
|---|---|---|
| 1.7 | Prerequisite: the product's Supabase project exists; one project serves as staging until the production project is created before the pilot (decided 2026-11-20). Migrations: businesses (with the settings in spec section 5), business domains, clients (billing contacts, invoice prefix), locations with their contacts and approved signers, users and memberships, audit log | Migrations apply cleanly to an empty database |
| 1.8 | Row-level security policies for every table | Automated test: business A cannot read or write business B; a client user cannot see a location outside their membership, and one whose membership lists all of the client's locations sees each of them |
| 1.9 | Invite-only login by emailed code, long session, sign out | An uninvited email cannot sign in |
| 1.10 | Role-based landing: client user, admin, platform owner | Each role lands on its own screen and cannot open the others |
| 1.11 | Admin screens: clients, locations, users, invite and remove | Removing a user ends their access immediately |

### C. Catalog, pricing and aliases

| # | Task | Check |
|---|---|---|
| 1.12 | Migrations: products (both language names), price lists and items, product aliases | Applies cleanly |
| 1.13 | Import script for LAMO's products and price list | Imported counts match the source files |
| 1.14 | Domain pricing function: lines in, priced lines plus adjustments out | Unit tests, including location override and a missing price |
| 1.15 | Admin screens: catalog, price lists | A price change affects new orders only |
| 1.16 | Seed aliases from LAMO's history; admin alias screen | Admin can add, edit and remove an alias |

### D. Ordering

| # | Task | Check |
|---|---|---|
| 1.17 | Migrations: orders, order items, order adjustments, intake messages, AI runs | Applies cleanly |
| 1.18 | Use cases: create draft, change draft, submit order, with duplicate-submit guard; requested delivery date from the cutoff time and delivery days; late orders to the admin to approve or leave | Submitting twice creates one order; an order before the cutoff defaults to the next delivery day and one after it to the day after; a late order for the earlier day waits for the admin, and approval is recorded |
| 1.19 | Client screens: tap ordering, search, reorder my usual, review, confirmation, history | A phone user completes an order in both languages |
| 1.20 | Adapters behind interfaces: AI model, speech-to-text | Swapping the provider touches one file |
| 1.21 | Order assistant, typed: alias match, AI for the rest (catalog-limited, structured output, validated), one clarifying question, follow-up changes | Test set of typed Spanish and English orders produces correct drafts |
| 1.22 | Learning: corrections saved as client aliases; flagged lines go to the admin | A corrected phrase matches by itself on the next order |
| 1.23 | Order assistant, spoken (only if phase 0 passed voice) | Recordings test meets the agreed threshold |
| 1.24 | AI run logging and a replayable test set | Replaying the set prints an accuracy figure |

### E. Invoicing and printing

| # | Task | Check |
|---|---|---|
| 1.25 | Migrations: invoices (status draft / issued / void, void fields, replaces invoice, revision number), invoice items, invoice revisions, credit memos and their lines (tables only; issuing comes in phase 3), print jobs, the `billable_invoices` view (latest revision, amount owed after applied credit memos). Invoice numbering from a starting number, shared or per client with the client's prefix; credit memo sequence per business; both assigned atomically | Parallel confirmations never produce a duplicate or skipped number, in shared and in per-client mode; a test credit memo row reduces the amount owed on the invoice it is applied to |
| 1.26 | Use cases: confirm order, create invoice, correct invoice by the business's method (void and replace, or revise under the same number) | An issued invoice cannot be changed without keeping the original. Void and replace: the voided invoice totals zero and is absent from `billable_invoices` and the balance, its replacement is present, the original remains in the PDF and audit log. Revise: only the latest revision counts and every earlier one is viewable |
| 1.27 | Invoice PDF in LAMO's layout, in the client's document language (English by default), with the conditional discount line and the copy labels setting | Side-by-side match with the sample invoices in `inputs/sample-invoices/`; a 47-line invoice fits on one page and a 48-line invoice continues onto a second page with the Total and signature on the last; no discount wording when none applied; copy labels show or hide per the setting |
| 1.28 | Before designing, ask the owner whether the order inbox and invoice screens are touch first (`decisions.md`, 2026-11-20). Admin screens: orders inbox with flagged lines and late orders, order detail, invoices list filterable by status with "Correct invoice", print queue with Print and Reprint, settings for numbering, correction method, cutoff and delivery days, copy labels and contacts | Void and replace: the new invoice prints marked "Replaces invoice N" and the voided one shows VOID and "Replaced by N". Revise: the invoice prints under the same number marked REVISED |
| 1.29 | Accounting connector interface, tables and the "none" adapter (1B) | Confirming an order with the connector off creates no queue rows and no errors |
| 1.38 | Substitution before invoicing: on a submitted order the office replaces a product with another from the catalog, or a written-in one; the line records what it replaces | The invoice shows the substitute at its own catalog price and the order keeps what was originally asked for; a written-in substitute without a price prints "To be priced", and an order with no price at all cannot be invoiced |
| 1.39 | Month's invoices for a client: one file with a cover list (invoice, date, location, amount owed) and every invoice PDF, built from `billable_invoices` | The file's total equals the client's amount owed for that month; voided invoices are absent and listed as voided |

### H. Tools and MCP (1A)

| # | Task | Check |
|---|---|---|
| 1.30 | Tool catalog: every 1A action, setting and report declared once as a tool (read or write, permissions, input schema), reusing the proof of concept's catalog shape | Each tool enforces the caller's permissions; a test lists the catalog and fails if a use case has no tool |
| 1.40 | MCP server generated from the tool catalog, signing outside AI apps in as a user through Supabase OAuth 2.1, with the consent page at the shared address (reuse the proof of concept's `mcp` function and consent view) | Claude Code connects, signs in as a LAMO admin and lists the tools; a signed-out call gets 401; a user of another business sees none of LAMO's data |
| 1.41 | Two-step changes over MCP (table `tool_confirmations`): every write tool has prepare (returns a plain summary and a confirmation id that expires) and confirm; code re-checks the role at confirm; every call is in the audit log with who, what and through which app | Voiding an invoice and changing a setting from Claude Code each stop at the summary until confirmed; a confirm with a wrong, used or expired id is refused; a client user is offered no write tool |
| 1.42 | Read tools for reports: invoices by date range, location, status and product ordered; amount owed; the month's invoices; current settings | A fixed set of report questions asked from Claude Code returns the same numbers as the screens |

### F. Admin chat (1B)

| # | Task | Check |
|---|---|---|
| 1.31 | Admin chat screen over the same tools | Fixed question set answered correctly; a change happens only through the confirm step |

### I. Voice pilot and automated monthly send (1B)

| # | Task | Check |
|---|---|---|
| 1.43 | Speech-to-text adapter behind the interface from task 1.20, a per-user voice switch (off by default), and the microphone on the admin chat | With the switch off there is no microphone; with it on for the owner, a spoken report request returns the right report and a spoken "create invoice" stops at the confirm step |
| 1.44 | n8n workflow that signs in over MCP, fetches the month's invoices file per client and emails it to the accountant and the client's billing contacts, recording each send | A rerun for the same month does not send twice |

### G. Hardening and pilot

| # | Task | Check |
|---|---|---|
| 1.32 | Security pass: secrets scan of the bundle and repository, rate limits on login and AI endpoints, security review of pending changes | No findings left open |
| 1.33 | Backups on; restore drill; runbook (deploy, roll back, restore, rotate a key) | Restore performed once; `docs/runbook.md` exists |
| 1.34 | Price accuracy test against real past orders | All invoice totals match |
| 1.35 | Spanish review by a native speaker | Corrections applied |
| 1.36 | Blueprint Definition of Done | Every line pass or not applicable with reason |
| 1.37 | Pilot: one real location orders through the portal for a week alongside the current process | No invoice errors; issues logged and fixed |

Phase 1 closes when every exit check in `roadmap.md` passes.
