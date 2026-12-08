# Notifications and events

Agreed with the owner, 2026-12-07. One screen design replaces every notification setting and every
"what customers see in an order's history" setting. Before go-live.

## The idea

Every screen lists the events exactly as an order's history shows them (icon and word). Beside each
event, what the level decides: whether it shows on the order page, whether the customer sees who did
it, and which channels tell people of it. A level that sets nothing follows the one above it, shown
read-only with where it comes from; any value can be set or reset. No locks: everything can be
changed (owner).

| Level | Who edits | Sets |
|---|---|---|
| App | (code) | Starting values, below |
| Business, **Your team** | Business admins | Its office and drivers: order page, goes to (Office, Drivers), channels |
| Business, **Customers** | Business admins | Starting values for every client |
| Client | Business admins | Its locations follow it |
| Location | Business admins | Follows its client until set |
| Person | Each person, for themselves | Opts out of In-app and Email; opts in to SMS, WhatsApp, Push; may take an event that does not go to them by default |

A channel on at a level means: In-app and Email reach the person unless they turn it off; SMS,
WhatsApp and Push are allowed, and reach the person once they turn it on. SMS and WhatsApp show
"Not available yet" until they have a sender.

Columns: Order page, Show who (customers only), In-app, Email, SMS, WhatsApp, Push. The team also has
"Goes to" (Office, Drivers) per event; customers have "Tell" per screen: whoever placed the order, or
everyone at the location.

- **Order page, team:** a step turned off is tucked under "Show all steps (n more)", never removed.
- **Order page, customers:** a step turned off is not shown to them.
- **Show who, off:** the customer sees the business's name. Today they always see "the office".
- The person who did a step is never told of it, but for Signed in your name.

## The events

Starting values: P order page, W show who, then channels (I in-app, E email, U push). "—" means the
event does not apply to that side.

| # | Event (history word) | Steps | Team: goes to, channels | Customers: P W, channels |
|---|---|---|---|---|
| 1 | Ordered | submit_order | Office, Drivers: I U | P, off |
| 2 | Changed (by the customer) | change_order | Office, Drivers: I U | P, off |
| 3 | Products changed (by the office) | edit_line, add_line | Drivers: I U | P (as "sees changes" today): I E U |
| 4 | Day changed | move_delivery | Drivers: I U | P: I E U |
| 5 | Cancel asked | ask_to_cancel | Office: I U | P, off |
| 6 | Kept (cancel declined) | keep_order | off | P: I E U |
| 7 | Canceled | cancel_order | Drivers: I U | P: I E U |
| 8 | Canceled by the business | office_cancel | Drivers: I U | P: I E U |
| 9 | Invoiced | issue_invoice | Office: I | P: I E U |
| 10 | Invoice taken back | undo_confirm | off | P, off |
| 11 | Invoice corrected | void, open, reissue, revise | Office: I | P: I E U |
| 12 | Delivered | record_delivery (all seven ways) | Office: I | P: I E |
| 13 | Signed in your name | the signer only | — | I E U (as "tell signer" today) |
| 14 | Payment | payment put on the invoice | off | P as "customers see balances" today, off |
| 15 | Payment taken off | a reversal | off | P as 14, off |
| 16 | Credit | memo issued or voided | off | P, off |
| 17 | Not invoiced yet | (reminder) | Office: I | — |
| 18 | Time to order | (reminder, only once asked) | — | I E U |
| 19 | Favorite ready | (reminder, only once asked) | — | I U |

Every customer's event may also go to their colleagues at the location (1, 2, 5, 7), off at first.
Statements and product photos are not order events and stay where they are.

The migration copies today's answers so nothing changes on day one: sees changes, the allowed
events, tell signer, everyone at the location, customers see balances, each person's choices.

## Stages

1. Shared rules, test first: the event list, and the resolution of one answer through the levels.
2. Database: the settings table, its access rules, today's answers copied, one read and one save
   use case with their permission. The order history reads Order page and Show who from it; the
   queue reads who to tell; Signed in your name replaces tell signer.
3. New notifications, off at first: 10, 14, 15, 16 and the customers' copies of 1, 2, 5, 7, with
   their words in English and Spanish. The credit memo's PDF to the client's billing contacts stays with the client's Receipts setting, as payment receipts do: it goes to billing contacts, not to a location's people.
4. One shared screen: a grid on a desk; on a phone the list with one sheet per event. Business
   (Settings), client, location (inside its client), each person's Preferences.
5. The order page: tucked steps for the team; customers' steps and Show who.
6. Remove what it replaces: Settings' Notices and What customers see (their history and notice parts),
   the location's switches, the channel picker on person forms, the old Preferences list, and the old
   columns and tables once shipped.
7. Help (one page, English and Spanish, its tool for agents) and the decision log.

## Progress

- Stages 1 to 7 built and checked on `main` (2026-12-07), not yet shipped.
- Left for after shipping: a migration that drops the old columns and tables
  (`notification_allowances`, `notification_preferences`, `client_sees_changes`, `tell_signer`,
  `memberships.channels`, and the functions `save_location_settings` and `set_notification_choice`).
