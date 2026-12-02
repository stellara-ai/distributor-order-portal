# Notifications: plan

Approved by the owner on 2026-11-27: in-app, email and phone push first; SMS from the owner's already-approved number for now; WhatsApp switched on when approved; every other question at its default. **Everything is configurable, including language, even where no screen sets it yet** (owner).

## What it is

When something happens to an order, the people who need to know are told, on the channels they chose, in their language. Each notification is also readable by an agent ("what's new for me") and each person's choices can be changed by voice or text ("stop texting me about deliveries"), as every feature is.

## How it works

1. **One outbox.** The same database step that changes an order writes the notifications it causes: who gets it, the event, the channel, the language, a short payload, and a key built from the event, the order and its version. The key is unique, so a retry or a repeated action never sends twice.
2. **One sender.** A worker on the database clock (as invoices are issued today) sends what is waiting in the outbox through one adapter per channel, retries with a growing wait, and records sent, failed or skipped with the reason.
3. **Channels, behind adapters the app owns:**
   - **In-app:** each person's list, newest first, read and unread; a live cue when something new arrives (Supabase Realtime, already part of `supabase-js`).
   - **Email:** through Votel, as sign-in codes and printing already are.
   - **Phone push:** the installed app on a phone or desk (web push; on iPhone only once the app is installed). Keys kept as Supabase secrets, typed by the owner.
   - **SMS:** from the owner's approved number for now; LAMO's own registered number when it has one (see below).
   - **WhatsApp:** when the business account and its message templates are approved.
4. **Who gets what is data, not code.** Each event × channel has a default per role; the business may change its defaults; each person may change their own. Nothing about who, which channel, or the wording is hardcoded.
5. **Language.** Each message is written in its reader's language (the person's language, else the business's document language), from message templates per event, channel and language. Templates live as data with the app's wording as the default, so a business can later word its own.

## Events (v1)

| Side | Event | Default channels |
|---|---|---|
| Chef | Order confirmed (invoiced) | In-app, email, push |
| Chef | Changed by the office (substitution, price, removed line) | In-app, email, push |
| Chef | Delivery day moved | In-app, email, push |
| Chef | Delivered, with a link to the invoice or receipt (a link, never an attachment) | In-app, email |
| Chef | Cancel request answered | In-app, email, push |
| Office | New order | In-app (push and email off until each person turns them on) |
| Office | Changed by the chef | In-app |
| Office | Cancel requested | In-app, push |
| Office | Still not invoiced after its cutoff | In-app |
| Office | Delivery signed | In-app |

**The office hears every office event; a chef only the events they are subscribed to, out of those the business allows chefs** (owner, 2026-11-27). Which chef events are allowed is a business setting with a per-location override (`notification_allowances`; absent, all five); a location that hides the history of changes from its chefs is never offered "changed by the office". A chef's subscription is their per-event, per-channel choice, on by default for the allowed events.

Chef notifications go to the person who placed the order, and to the location's notification addresses (a list kept per location; set by the office). Every office person gets office events in-app. No quiet hours in v1; a per-person quiet-hours setting can be added to the preferences without changing anything else.

The chef's reminder before the cutoff stays in phase 1B, as the roadmap says.

## SMS and WhatsApp

- **SMS now:** the owner's number +18457774748, already approved. It is not in LAMO's Votel account (that account has no numbers and no 10DLC registration as of 2026-11-27), so the app sends through the account that holds it, the owner's Kerwin Londono parent account (owner, 2026-11-27), with that account's key kept as the Supabase secret `VOTEL_SMS_API_KEY`, typed by the owner. The number's Votel ID is `2d320d83-3844-431f-bfba-052cf35c4cf7` (not secret; kept in the business's `notification_options`, with the number).
- **SMS for production:** carriers tie a 10DLC number to the brand and use it was registered for. LAMO's order texts should go out under LAMO's own brand and campaign, registered in Votel (Settings → Phone → SMS, done by the account owner). The sending number is a business setting, so the switch is a change of data.
- **WhatsApp:** the business account (Meta business verification) and message templates per event and language, registered by the owner; switched on per event when approved.

## Data (migrations shown before they are applied)

The catalog of events, their default channels per role and the app's own wording (English and Spanish) live in code (`core/notifications.ts`), since every table carries a business. The database holds what a business or a person changed:

- `notification_defaults`: a business's own default per event, role and channel.
- `notification_preferences`: a person's own choice per event and channel.
- `notification_templates`: a business's own wording per event, channel and language.
- `location_notification_addresses`: more addresses for a location's chef notifications (email, SMS, WhatsApp), each with its language.
- `notification_allowances`: which chef events a business allows, and a location's own answer.
- `notification_events`: each order step that should tell someone, written by the database in the same transaction as the step (from its audit record). A confirmation becomes an event when its invoice is issued, after the time to undo, so nobody hears of a confirmation that was taken back.
- `notifications`: the outbox and the in-app list (recipient or address, event, channel, language, payload, unique dedupe key, status, attempts, next try, sent, read); live to its reader through Realtime.
- `push_subscriptions`: each person's installed devices.
- `business_settings.notification_options`: the number texts go out from, WhatsApp on or off.
- Row-level security: a person reads only their own in-app notifications, choices and devices; the office reads its business's defaults, wording and addresses; only the server writes.

First migration: the tables above. Second: writing the outbox from each order change, and the worker that sends it.

## Order of work

| Step | Work | Estimate |
|---|---|---|
| 1 | Migration (shown first); the outbox, rules for who gets what, templates in English and Spanish; the worker; email | 1.5 days |
| 2 | In-app list and live cue (office's "new order came in" included); per-person settings screen; agent tools | 1.5 days |
| 3 | Phone push | 1.5 days |
| 4 | SMS from the owner's number | 0.5 day |
| 5 | WhatsApp, when approved | 1 day |

Checks: tests for who gets what, language choice and the no-double-send key; each event triggered in the demo and on staging; each channel received on a real device; English and Spanish.

## Progress

- 2026-11-27: plan approved. First migration applied as `20261127212740_notifications`.  Second migration applied as `20261128034317_notification_events` (allowances, events from audited steps, claim and wake; the clock is added with the deploy). `VOTEL_SMS_API_KEY` saved by the owner; LAMO's `notification_options.sms` set on staging (number, its Votel ID, `account: parent`) with the owner's approval.
- 2026-11-28: the rules for who is told, on which channels, in which language (`core/notifications.ts`), the wording in English and Spanish (`core/notificationWords.ts`), the sender (`use-cases/notifyWorker.ts`, the `notify` function) with email and the in-app list, all tested; not deployed. The office's line edits were not yet events: added by `20261128035714_office_change_events`. The office's changes to an order are told once, five minutes after the last.
- 2026-11-28: merged to main; `notify` deployed; the clock applied as `20261128040824_notify_clock` (wakes the sender every minute; a message left in "sending" is taken again after ten minutes).
- 2026-11-28: the in-app list: a bell with the unread count in the office's and the chef's bars (owner: every bar), a dropdown on a desk and the side drawer on a phone; new ones arrive live through Supabase Realtime (a WebSocket, as a doorbell only), with the list fetched again every two minutes and on return to the app as the safety net (owner, 2026-11-28). Marking read goes through the `notifications` function (not yet deployed).
- 2026-11-28: the first real orders found the sender refused (42501): the tables' check functions were not executable by the server's role. Fixed by `20261128042852_notification_check_rights`; the waiting events were kept and are sent on the next run. Lesson: stand-in stores do not catch database rights; check a new table's writes on staging before calling it done.
- 2026-11-28: the bell stayed empty: signed-in people had no right to read the notifications tables (this project grants each table on its own) nor to run the read rule's helper. Fixed by `20261128043124_notification_read_rights`, checked as an office person (their own 17, no one else's) and as a chef (none of the office's). Lesson, kept from now on: before a migration counts as done, run its tables' reads and writes on staging as a real signed-in person and as the server.
- 2026-11-28: how long notifications are kept (read 90 days, unread 180, sent emails and texts 90; per business in `notification_options.keep`), with a nightly cleanup at 08:41 UTC: `20261128100000_forget_old_notifications`, run by the owner in the SQL editor (the tool declined it), so staging's migration history does not list it.

## Update (owner, 2026-12-02): channels the business pays for, and who sees which history

**1. A business switches whole channels on or off.** In-app is always on. Email, phone push, text and
WhatsApp are each a business switch (Negocio → Avisos), because text and WhatsApp cost money per
message and the business decides whether to pay. A channel switched off is not offered to anyone in
Avisos, nothing is sent on it, and each person's own choices for it are kept, so switching it back on
restores them. Then, as today: the business's defaults per event × audience × channel, each person's
own choices, and the per-location allowances. For new businesses: text and WhatsApp on only for drivers
and staff (decision of 2026-12-02). Exists in data only (`notification_options`: the text number,
WhatsApp on or off); still to do: one switch per channel, its screen, and hiding switched-off channels
from people's choices.

**2. Which history steps each audience sees, per step type.** Every audited step of an order (sent,
changed by the customer, changed by the office and how, confirmed, invoiced, cancel asked or
answered, moved, loaded, delivered, signed, and the rest) gets a setting per audience: **office**
(sees all by default), **customer** (today's rules as the default: their own steps and the outcomes,
the office's changes only where the location shows them, never an undone confirmation or a
price-only edit) and **driver** (new: by default only what matters for the delivery, such as moved,
canceled, the lines changed, loaded and delivered). Business default, overridden per location for
customers. The same switches decide which steps can become notifications for that audience, so a
step no audience sees is never sent to it. Today only the customer's rules exist, partly fixed in the
database (`private.customer_sees_step`), and drivers have no history view.

**Screens:** both live in Negocio's third block, "Avisos" (channels, defaults) and "What customers
see", widened to "Who sees what" with the three audiences. Agent tools for both ("turn WhatsApp off
for the business", "let drivers see the office's changes").

