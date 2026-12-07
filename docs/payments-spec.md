# Payments and statements

The spec of record for receivables: what each client owes, the monthly statement that asks for it, and the payments that settle it. Agreed with the owner on 2026-12-06; built from 2026-12-07. It extends `build-spec.md` (credits and credit memos, the monthly statement, the accounting connector) and follows the decision of 2026-12-06 in `decisions.md` (payments as unchangeable money events). Where this file and `build-spec.md` disagree on payments or statements, this file wins; `build-spec.md` points here.

## 1. Why, and how LAMO works today

Each month Olga gathers every unpaid invoice of the hospital group, prints or saves copies of all of them, and sends them to the group's accountant, **LemonTree**, who pays for all five locations. LemonTree compares each invoice with the copies the hospitals hold and pays by **check**. Olga uses QuickBooks Desktop; whether she records the checks in it is still to be confirmed. Nothing in the app records that an invoice was paid, so the app cannot say what is owed, what is overdue, or which invoices to send.

The module puts that month in the app: the statement is prepared from the invoices still owed, sent to LemonTree with the same invoice copies, and the check that comes back is recorded against it, so every invoice it pays shows as paid.

## 2. Outcomes (what is true when it is done)

1. **Every issued invoice says what is still owed on it**: Unpaid, Partly paid or Paid, its due date, and how many days overdue. The office can find them all with one filter and see each client's balance.
2. **A statement per client** is prepared on the business's statement day (or whenever the office asks), listing every invoice still owed, grouped by location, with each invoice's copy. The office reviews it and taps **Send**; it reaches the client's billing contacts (LemonTree) by email, with a copy to the office.
3. **A check is recorded in under a minute**: amount, check number and date, against the statement it pays. The invoices on the statement come ticked; if the check matches, one tap marks them all paid. A short check leaves what it did not pay open; an extra amount stays as credit on the client.
4. **Nothing about money is ever edited or deleted.** A mistake is reversed by a new record, with who, when and why, and the balance follows.
5. **Unpaid invoices carry forward** to the next statement until they are paid.
6. **Old invoices start right**: before the first statement, the business sets its opening balance, so invoices already paid before the app are not asked for again.
7. **The business sets it up once** under Business: payment terms, statement day, sending on review or automatically, who gets copies, which payment methods it takes, and whether customers see their balance.
8. **Every action is also an agent tool** (record a payment, find what is owed, prepare and send a statement), through the same use cases and permissions, with a help page each.
9. **Money never passes through Stellara.** The app records payments; it does not take them, in this module.

Not in this module (see section 12): online payment links, QuickBooks sync, Google Drive copies, credit memos being issued (their tables exist; issuing is phase 3).

## 3. Words

| Word | Meaning |
|---|---|
| Owed | An issued invoice's total, minus issued credit memos applied to it, minus payments applied to it. Never below zero. |
| Payment | Money received from a client once: an amount, a date, a method (check, bank transfer, Zelle, cash, card, other), a reference (the check number). Belongs to a client, not to an invoice. |
| Applied | The part of a payment put against one invoice. A payment may be applied across many invoices; an invoice may be paid by many payments. |
| Credit (on the client) | The part of a payment not applied to any invoice. It can be applied later to another invoice of the same client. |
| Reversal | A new record that undoes a payment (a bounced check, a mistake) or one application of it. The original stays. |
| Statement | One client's request for payment, as of a date: the invoices owed at that moment, frozen, with their amounts, files and when and to whom it was sent. Numbered per business (S-1001). |
| Billing contact | A person at or for the client who receives statements and payment receipts (LemonTree's accounts payable). Kept on the client. |
| Terms | Days from the invoice date until it is due (0 = due on receipt). Business default, a client may differ. |
| Opening balance | The starting point: the invoices from before the module that were already paid, settled by one recorded entry so they are not owed. |

Spanish screen words are chosen in the build with the fewest words (Pagada, Pago parcial, Pendiente, Estado de cuenta, Cheque, Saldo a favor).

## 4. Money rules (enforced on the server, whoever asks)

1. **Cents only.** Every amount is a whole number of cents (`bigint`), as the invoices already are. No decimals anywhere in storage or rules.
2. **Unchangeable records.** Payments, applications, reversals and statements are inserted, never updated in their amounts or targets, never deleted. Row-level security gives the browser read access only; every write goes through a use case and a `security definer` function, as everything else does.
3. **What an invoice owes** comes from one view, `invoice_balances`, built on `billable_invoices` (issued invoices at their latest revision, credit memos counted) less the payments applied. Every screen, statement, filter, report and tool reads it; nothing else computes a balance.
4. **No over-applying.** An application can never make an invoice's applied total exceed what it owes before payments, nor a payment's applied total exceed its amount. Checked in the database function under a row lock on the payment and the invoices, so two people applying at once cannot overshoot.
5. **Same client only.** A payment is applied only to invoices of its own client (any of its locations).
6. **Idempotent.** Recording a payment carries a request id made on the device; a retry with the same id returns the first result and records nothing new. The same for sending a statement and for every application batch.
7. **Voided and revised invoices.**
   - A void counts as zero (it leaves `billable_invoices`). Payments applied to it do not vanish: on voiding an invoice that has payments, the server reverses those applications in the same transaction, which returns the money to the client's credit, and the office is told ("$412.50 is back as credit on Hospitales"). When the replacement is issued, the office applies the credit to it (one tap, offered on the replacement).
   - A revision changes the total in place (same invoice); what was applied stays. If the new total is below what was already applied, the extra returns to credit by an automatic reversal of the excess, recorded with the revision as its reason.
8. **Reversing a payment** (bounced check, recorded twice, wrong client) reverses every application of it at once and records the reason. A reversed payment counts for nothing; it stays visible, struck through, with its reason.
9. **Moving money between invoices** is a reversal of one application plus a new application, never an edit.
10. **Credit** is the payment's amount minus its live applications. It is shown on the client and offered whenever an invoice of that client is owed.
11. **Status of an invoice:** Paid when owed is 0 and it had something to pay; Partly paid when some is applied and some owed; Unpaid when nothing is applied. **Overdue** when owed > 0 and today (in the business's time zone) is past the due date; the days overdue are shown.
12. **Due date** = invoice date + the client's terms (else the business's). Kept on the view, computed from the setting in force when read (a change of terms moves due dates of invoices still owed; documented in help).

## 5. Data (one migration, versioned)

New tables, each with `business_id`, row-level security on, office-readable through policies that check `office.open` (customers read only what section 9 allows), written only by functions. All grants explicit, as the platform notes require for new tables.

- **`payments`**: `id`, `business_id`, `client_id`, `received_on` (date), `amount_cents` (> 0), `method` (`check`, `bank_transfer`, `zelle`, `cash`, `card`, `other`, `opening_balance`), `reference` (check number or transfer id, up to 60), `note` (up to 280), `statement_id` (nullable: the statement it answered), `request_id` (unique per business), `recorded_by` (membership), `recorded_via` (`portal`, `mcp`, `assistant`, `system`), `recorded_at`.
- **`payment_applications`**: `id`, `business_id`, `payment_id`, `invoice_id`, `amount_cents` (> 0), `applied_by`, `applied_via`, `applied_at`. Never changed; undone only by a row in `payment_reversals`.
- **`payment_reversals`**: `id`, `business_id`, `payment_id`, `application_id` (null = the whole payment), `amount_cents`, `reason` (required, up to 280), `kind` (`bounced`, `mistake`, `moved`, `void`, `revision`), `reversed_by`, `reversed_via`, `reversed_at`. A reversed application counts as its amount minus its reversals.
- **`statements`**: `id`, `business_id`, `client_id`, `number` (per-business sequence, from `business_settings.next_statement_number`, prefix `S-`), `as_of` (date), `status` (`draft`, `sent`, `canceled`), `total_cents` (owed at preparation), `prepared_by`, `prepared_via`, `prepared_at`, `sent_to` (text[] of addresses), `sent_by`, `sent_at`, `pdf_path`, `sheet_path`, `send_result` (jsonb: route, message ids, error), `request_id`. A draft may be prepared again (canceled and replaced); a sent statement is never changed.
- **`statement_invoices`**: `statement_id`, `invoice_id`, `location_id`, `owed_cents` at preparation, `revision` at preparation. Frozen when the statement is prepared.
- **`client_billing_contacts`**: `id`, `business_id`, `client_id`, `name`, `email`, `receives_statements` (default true), `receives_receipts` (default true), `active`. A client may have several (LemonTree's AP inbox and a person).
- **View `invoice_balances`**: from `billable_invoices` plus live applications: `paid_cents`, `owed_cents`, `status` (`unpaid`, `partly_paid`, `paid`), `due_on`, `days_overdue`, `last_paid_on`. `security_invoker` so RLS applies.
- **View `client_balances`**: per client and per location: owed, overdue, credit (unapplied), and aging buckets (current, 1–30, 31–60, 61–90, 90+).
- **`business_settings`** gains `next_statement_number` (default 1001) and a `payments jsonb` holding the settings in section 7. The existing empty `accountant jsonb` holds the business's own accountant (`accountant.email`), used for copies.
- **`clients`** gains nothing for terms: the client's terms override lives with the other client settings (the clients' settings mechanism of 2026-11-30).
- **Storage:** a private bucket `statements`, paths `<business>/<statement id>/<file>`, read by the office through signed links; the email carries a public link only when the file is too large to attach (section 8).
- **Functions** (`security definer`, `search_path ''`, each checking the permission with `private.require` and writing the audit log): `record_payment`, `apply_payment`, `reverse_payment`, `reverse_application`, `set_opening_balance`, `prepare_statement`, `cancel_statement`, `mark_statement_sent` (worker only), `save_billing_contacts`. The void and revise functions gain the automatic reversals of rule 7, rewritten from their live definitions by exact text.
- **Audit log** actions: `record_payment`, `apply_payment`, `reverse_payment`, `reverse_application`, `opening_balance`, `prepare_statement`, `send_statement`, `cancel_statement`, `change_billing_contacts`.

## 6. Permissions

- New permission **`payments.manage`**: record, apply, reverse, set the opening balance, prepare, cancel and send statements, edit billing contacts. In the office group. Given by default to **Administrator** and **Billing**. Drivers do not get it (a check handed at the door is noted on the delivery and recorded by the office; recording at the door is a later option, section 12).
- Seeing balances, statements and payments: `office.open`.
- Settings in section 7: `settings.manage` (as every business setting); a client's terms and billing contacts: `clients.manage` or `payments.manage`.
- Customers: see section 9.

## 7. Business settings (Business → Payments, a new settings page)

Every setting has a default, so nothing blocks the first use. All are tools through `changeSettings`.

| Key | What | Default | Levels |
|---|---|---|---|
| `payments.terms` | Days until an invoice is due: Due on receipt, 7, 15, 30, 45, 60 | 30 | business, client |
| `payments.methods` | Methods offered when recording: check, bank transfer, Zelle, cash, card, other | check, bank transfer, Zelle, cash | business |
| `statements.day` | Day of the month statements are prepared: 1–28, or Off (prepared only on request) | 1 | business |
| `statements.sending` | After preparing: **Review, then Send** (a person taps Send) or **Send automatically** | Review | business |
| `statements.includes` | Every invoice still owed as of the day (carry forward), or only invoices dated in the month before | Every invoice still owed | business |
| `statements.grouping` | One statement per client with a section per location, or one per location | Per client | business, client |
| `statements.copyTo` | Copies of every statement sent: the business's email, its accountant, office people chosen | The business's email | business |
| `statements.attach` | What the email carries: the combined PDF; the spreadsheet too | Both | business |
| `payments.receipts` | Email the billing contacts a receipt when a payment is recorded | On | business, client |
| `payments.customersSee` | Customers see Paid, Partly paid, Due on each invoice and their balance | Off | business, client |
| `accountant.email` | The business's own accountant, for copies | none | business |

On the client's page (Business → Clients → a client): **Billing contacts** (add, remove, which receive statements and receipts), **Terms** (as business, or its own), its **balance** (owed, overdue, credit, aging) and its **statements**.

## 8. Statements

**Preparing.**
- On the statement day, the database clock (pg_cron, already running the invoice and notice workers) wakes a statement worker at 06:00 in the business's time zone. For each active client with a billing contact and something owed, it prepares a statement as of that day. A client with nothing owed gets none. Preparing twice the same day for the same client is refused (idempotent by client and day).
- The office may prepare one at any time for a client (**Prepare statement** on the client or in Payments), as of today.
- Preparing freezes the list: each invoice owed as of that day, its location, its revision and what it owed, grouped by location, oldest first. Voided invoices are not listed; a note lists invoices voided since the last statement and what replaced them, so LemonTree's comparison never finds a missing number unexplained. Credit memos applied show under their invoice. Unapplied credit shows at the end and is subtracted from the total due.

**The files** (built by the worker, server-side, with the PDF library the invoices use, in the client's document language):
- **One combined PDF:** a summary page (business, client, statement number and date, terms, each location with its invoices: number, date, due date, total, paid, owed, days overdue; the location's subtotal; total owed; credit; "Please pay by check to …" from the business's details), then for each location a divider page and each invoice's current PDF (the issued copy at its current revision, signed copy when signed), in the summary's order. Page numbers and the statement number on every page added by the summary only; invoice pages are the invoices as issued, unchanged.
- **A spreadsheet** (CSV, the export's conventions): one row per invoice with location, number, dates, total, paid, owed, overdue days.
- Stored in the `statements` bucket; the statement records their paths.

**Reviewing and sending.**
- With **Review**, the office gets a notice "Statements ready (3)" and the Payments screen lists the drafts. Each opens to its summary and its PDF; **Send** sends it, **Prepare again** replaces a draft (for example after a late payment), **Cancel** drops it with a reason.
- With **Send automatically**, the worker sends right after preparing and the office gets "Statements sent (3)".
- Sending emails every billing contact who receives statements, with the combined PDF attached and the spreadsheet as a second attachment where the route allows it, else as a link, plus copies per `statements.copyTo`. Subject: "{Business} statement S-1042 · {Client} · {Month}". Body: the total owed, the locations, the due date, how to pay, a reply-to of the business.
- **Size:** if the combined PDF is over the route's limit (to be measured on Votel; until measured, 10 MB), the email carries a link to it instead (an unguessable storage link valid 90 days), and says so.
- Sending is recorded with each route's answer. A failure leaves the statement as a draft with the error shown and Try again; a retry never sends twice (idempotent by statement id per recipient).
- A sent statement can be **sent again** (a resend to the same or other contacts), recorded as such; its contents never change.

## 9. Recording payments

**Against a statement** (the usual case for LAMO):
1. Payments → **Record payment**, or **Record payment** on the statement.
2. Choose the client (pre-filled from the statement), the statement (its latest sent one comes first), the amount, the date received (today by default), the method (check by default) and the reference (check number).
3. The statement's invoices that are still owed come ticked, with what each owes. The amount left to apply updates as invoices are ticked.
   - Equal: one tap, **Save**; all become Paid.
   - Short: untick what LemonTree did not pay, or leave all ticked and the last (newest) is Partly paid. The app says which.
   - Over: the rest is credit, shown before saving.
4. Save. A notice "Payment recorded" with Undo for the usual time (Undo is a reversal with kind `mistake`, made for the person automatically).

**Without a statement:** the same sheet with the client's owed invoices, oldest first, ticked up to the amount (the usual "oldest first" rule), each untickable.

**On an invoice:** the order's invoice line shows its status ("Paid May 3 · check 1234", "Owes $120.00 · 12 days overdue"); **Record payment** there opens the sheet for that invoice.

**Credit:** a client with credit shows it; applying it to an invoice is **Apply credit** on the invoice or the client (an application from the earlier payment).

**Reversing:** a payment's page has **Reverse** (reason required: bounced, recorded twice, wrong client, other). An application's line has **Move** (reverse it and apply elsewhere).

**Receipts:** when a payment is recorded (and `payments.receipts` is on), the client's billing contacts get an email: "Payment received: $3,240.00, check 1234, applied to invoices 1001, 1002, 1005", with what remains owed. A reversal of a payment that was receipted sends a short correction. Through the existing notification sender (email), with the business's brand.

**Notices in the app (office):** `statements_ready`, `statements_sent`, `statement_failed`, `payment_recorded` (to office people who subscribe), `credit_returned` (a void returned money to credit).

## 10. Screens

Mobile first, the app's patterns throughout (one pattern, one look): shared region pieces, `SheetDialog` for the record sheet, the bottom toolbar's five buttons on a phone with **Record payment** as the lead tool on the Payments screen, `ui-chosen` rows, keyboard lists, `AsyncButton`.

- **Office → Payments** (a new screen beside Orders): views **Owed** (clients with what they owe, overdue first), **Statements** (drafts first, then sent), **Payments** (newest first). Search by client, invoice number, check number, amount.
- **Statement page:** its summary by location, status, sent to and when, the PDF and spreadsheet, **Send** / **Send again** / **Prepare again** / **Cancel**, **Record payment**, and the payments that answered it.
- **Payment page:** amount, date, method, reference, who recorded it, each application (invoice, amount, Move), credit left, reversals, **Reverse**.
- **Client page:** balance and aging, billing contacts, terms, statements, payments, credit.
- **Orders list and order:** the invoice's payment status everywhere the invoice shows; **More filters → Payment**: Unpaid, Partly paid, Paid, Overdue; a built-in view **Unpaid**. The invoice export spreadsheet gains Paid, Owed, Due and Overdue columns.
- **Business → Payments** (settings page, section 7) and **Opening balance** (section 11).
- **Customers** (only with `payments.customersSee`): each invoice shows Paid / Partly paid / Due on, and the orders screen shows the location's balance. Never other locations' or other clients'. Never payments' references.
- Desktop: the Payments screen uses the desk layout (list and detail side by side), as Orders does.

## 11. Opening balance (before the first statement)

Required once per business before its first statement is sent (the Payments screen says so until done; Send is refused until it is).

1. Business → Payments → **Opening balance**.
2. Choose a date. Every invoice dated before it is listed per client, all ticked as **already paid**.
3. Untick the ones still owed (or paste/upload Olga's list of open invoice numbers; the app unticks those it finds and lists any it does not).
4. **Set opening balance**: the app records one payment per client with method `opening_balance` and reference "Opening balance {date}", applied to the ticked invoices. Reversible like any payment.

For LAMO's production project (a fresh project, the import run again): the imported invoices from September and October 2026 and anything before go-live are settled this way from Olga's list.

## 12. Integrations

| Integration | Needed now | State | What it takes | Configured at |
|---|---|---|---|---|
| **Votel email** (statement emails, receipts) | Yes | Built; documents go by Votel's messaging send (`/api/messaging/send`) with `message_data.attachments`, verified with one PDF (2026-12-04), not yet confirmed by Votel as supported. The workflow route takes one attachment only | Measure the size limit and whether two attachments go through on each route; if only one, the spreadsheet goes as a link. The owner's open question to Votel stays open | Existing email route per business |
| **Supabase Storage** | Yes | Built (invoices) | New private bucket `statements` | Migration |
| **pg_cron** (the clock) | Yes | Built (invoice, notice, photo workers) | One more job waking the statement worker each morning | Migration |
| **QuickBooks Desktop** | Later | Spec'd as an export (build-spec §11) | Either an import file (IIF) of invoices and payments that Olga imports, or Intuit's Web Connector (a program on her computer that QuickBooks Desktop talks to). Payments map to "Receive Payment" applied to the invoices. First confirm whether Olga records checks in QuickBooks at all; if not, the app is the receivables record and no sync is needed for payments | Business → Integrations (later) |
| **QuickBooks Online** | Later | Spec'd (build-spec §11) | OAuth connection, push invoices and payments; `fetchPaymentStatus` read-back | Business → Integrations (later) |
| **Google Drive** (a copy of each statement in Olga's Drive, a folder per client and location) | Later | Not built; the Google Cloud OAuth consent screen is not set up | Google sign-in for the business with the narrow `drive.file` scope (files the app creates only), the consent screen, possibly Google's review; a folder chosen once; each sent statement copied, idempotent | Business → Integrations (later) |
| **Online payment links** (Stripe ACH 0.8% capped at $5; cards optional, surcharge only where allowed) | Later, if a business wants it | Not built | Stripe Connect, each business its own Stripe account (money never through Stellara); a Pay link on statements and invoices; the webhook records the payment through the same `record_payment` with method `bank_transfer` or `card` | Business → Integrations (later) |

Nothing in this module waits on an integration marked Later.

## 13. Agent tools

Each is a use case with its input schema, its permission and a help page; each write is two-step (prepare, then confirm) when called by an agent, per build-spec.

| Tool | Read/write | Permission |
|---|---|---|
| `list_owed_invoices` (client, location, overdue only, as of) | read | `office.open` |
| `client_balance` (client: owed, overdue, credit, aging) | read | `office.open` |
| `aging_report` (all clients) | read | `office.open` |
| `record_payment` (client, amount, date, method, reference, statement or invoices, request id) | write, confirmed | `payments.manage` |
| `apply_credit` (client, invoice, amount) | write, confirmed | `payments.manage` |
| `reverse_payment` (payment, reason) | write, confirmed | `payments.manage` |
| `prepare_statement` (client, as of) | write | `payments.manage` |
| `send_statement` (statement, to) | write, confirmed | `payments.manage` |
| `list_statements` / `get_statement` | read | `office.open` |
| `set_opening_balance` (date, open invoice numbers) | write, confirmed | `payments.manage` |
| `save_billing_contacts` (client, contacts) | write | `payments.manage` or `clients.manage` |
| settings in section 7 | write | `settings.manage` via `changeSettings` |

Later: reading a photo of a check or of LemonTree's remittance list, proposing the payment and its applications for a person to confirm (AI proposes, code commits).

## 14. Help pages (`docs/help/`, one per task, English and Spanish, with the tool section)

Record a payment; Send a statement; Reverse a payment; Apply credit; Set the opening balance; Set up payments (terms, statement day, sending, copies); Billing contacts. README rows for each.

## 15. Tests (a task is done when its check passes)

- **Domain (pure, test first):** allocation oldest first; short and over amounts; credit; status and overdue in the business's time zone; due dates with terms; statement grouping and totals; nothing below zero; cents only.
- **Use cases:** each with its permission refusals, idempotent retries, input validation.
- **SQL (`supabase/tests/payments.sql`):** RLS (office reads, customers see only their own when allowed, other businesses nothing); over-application refused; two applications at once cannot overshoot; reversal counts; void returns applied money to credit; revision below applied returns the excess; statement freezing; sequence numbers; grants.
- **Worker:** the statement PDF has the summary and each invoice in order; a retry does not send twice; a too-large PDF goes as a link.
- **End to end:** prepare → send (to a test inbox) → record a check against it → every invoice Paid → next month's statement lists only what is still owed.

## 16. Build order (slices, each shippable)

1. **Ledger:** migration (tables, views, functions, permission, grants, bucket, cron job), core rules (`core/payments.ts`: allocation, status, due dates), use cases `recordPayment`, `applyCredit`, `reversePayment`, `setOpeningBalance`, registered in the `orders` function (or a new `payments` function), void and revise reversals; SQL and unit tests.
2. **Office: status and recording:** invoice payment status on orders and invoices, More filters → Payment, Unpaid view, export columns, Record payment sheet, payment page, Reverse, credit.
3. **Settings and clients:** Business → Payments page, billing contacts and terms on the client, client balance.
4. **Statements:** prepare (on request and by the clock), the worker (PDF, spreadsheet, storage), Payments screen (Owed, Statements, Payments), statement page, Send with review or automatically, email with attachment or link, record against a statement, notices.
5. **Opening balance** screen and tool.
6. **Receipts and customer view** (both off by default for customers; receipts on for billing contacts).
7. **Help pages, agent tool sections, decisions, roadmap**; checks (type, lint, tests, SQL tests); migration pushed on the owner's "push it"; site shipped on "ship it".

## 17. Open questions (none blocks the build; each is a setting or a field)

- LemonTree's email address(es) for the hospital group → billing contacts on the client.
- The statement day → `statements.day` (default the 1st).
- LAMO's payment terms → `payments.terms` (default 30 days).
- Does Olga record checks in QuickBooks Desktop? Decides whether a QuickBooks sync of payments is needed.
- Olga's list of invoices still open at go-live → the opening balance.
- Does a check ever arrive at the door with the driver? If so, recording by the driver is a later option.
- Votel: size limit and number of attachments on the messaging send (measured in slice 4).
