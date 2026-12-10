# WhatsApp templates

Every WhatsApp message the app sends, one row per template. A business may start a WhatsApp only with a template Meta approved for its account (`whatsapp.md`), so this is the full list of what goes out on WhatsApp. The texts themselves are in `supabase/functions/_shared/core/whatsapp.ts` once approved; drafts and how to enter them are in `whatsapp-template-drafts.md`.

Keep it current: add a row when a template is drafted, change its status when it is submitted, approved or rejected. A test fails when the app sends a template that is not here as Approved.

Status: **Draft** (written, not sent to Meta), **Submitted** (in Meta's review), **Approved**, **Rejected** (with Meta's reason), **In Meta, not used** (made before this list; the app never sends it). Category Utility, English and Spanish, ending in a button that opens the page in the app, unless the row says otherwise.

## LAMO Distributor (Messaging account "LAMO Distributor Corp - Zernio", ID 1158088183437678, in the portfolio "LAMO Distributor Corp")

Templates sit on the Messaging account, not the WhatsApp account (checked through Meta's API, 2026-12-10).

On 2026-12-10 every template moved to the bold-first-line pattern (`whatsapp-template-drafts.md`, "How every one reads"). Submitted below means the new wording is in Meta's review: an edit of one Meta had approved in the old wording, or a `_v2` name for one the app sends.

| Template | Tells | Who | Status |
|---|---|---|---|
| `driver_order_new` | A new order for today or tomorrow, with its items | Drivers | Approved |
| `driver_order_changed` | What changed on the truck, and the order now | Drivers | Approved |
| `driver_order_canceled` | An order canceled: leave it off the truck | Drivers | Approved |
| `driver_delivery_moved` | An order's day moved | Drivers | Approved |
| `driver_delivery_late` | An order not marked delivered by day's end | Drivers | Approved |
| `order_canceled_by_office` | The business canceled the customer's order | Customers | Approved |
| `order_changed_by_office` | The business changed the customer's order | Customers | Approved |
| `delivery_moved` | The order's delivery day moved | Customers | Approved |
| `cancel_answered` | The order was canceled, as asked | Customers | Approved |
| `cancel_answered_kept` | The order could not be canceled; it still arrives | Customers | Approved |
| `driver_order_new_v2` | A new order for today or tomorrow, with its items, in the bold-first-line pattern; replaces `driver_order_new` once approved | Drivers | Submitted |
| `driver_order_changed_v2` | What changed on the truck, and the order now, in the bold-first-line pattern; replaces `driver_order_changed` once approved | Drivers | Submitted |
| `driver_order_canceled_v2` | An order canceled: leave it off the truck, in the bold-first-line pattern; replaces `driver_order_canceled` once approved | Drivers | Submitted |
| `driver_delivery_moved_v2` | An order's day moved, in the bold-first-line pattern; replaces `driver_delivery_moved` once approved | Drivers | Submitted |
| `driver_delivery_late_v2` | An order not marked delivered by day's end, in the bold-first-line pattern; replaces `driver_delivery_late` once approved | Drivers | Submitted |
| `order_canceled_by_office_v2` | The business canceled the customer's order, in the bold-first-line pattern; replaces `order_canceled_by_office` once approved | Customers | Submitted |
| `order_changed_by_office_v2` | The business changed the customer's order, in the bold-first-line pattern; replaces `order_changed_by_office` once approved | Customers | Submitted |
| `delivery_moved_v2` | The order's delivery day moved, in the bold-first-line pattern; replaces `delivery_moved` once approved | Customers | Submitted |
| `cancel_answered_v2` | The order was canceled, as asked, in the bold-first-line pattern; replaces `cancel_answered` once approved | Customers | Submitted |
| `cancel_answered_kept_v2` | The order could not be canceled; it still arrives, in the bold-first-line pattern; replaces `cancel_answered_kept` once approved | Customers | Submitted |
| `order_confirmed_no_invoice` | The business confirmed the order, no invoice yet | Customers | Submitted |
| `order_confirmed_invoice` | The business confirmed the order; its invoice attached | Customers | Submitted |
| `order_delivered` | The order was delivered; its invoice attached | Customers | Submitted |
| `order_confirmed` | An older confirmation, English only, no button: not used, the two above replace it | Customers | In Meta, not used |
| `invoice_corrected` | The invoice was corrected | Customers | Submitted |
| `invoice_replaced` | An invoice voided and replaced by a new one | Customers | Submitted |
| `invoice_revised` | The invoice revised under the same number | Customers | Submitted |
| `invoice_voided` | An invoice voided, not replaced yet | Customers | Submitted |
| `signed_for_you` | An invoice signed in their name on someone else's device | Customers | Submitted |
| `signed_by_you` | They signed an invoice | Customers | Submitted |
| `signed_by_other` | Someone at their location signed an invoice | Customers | Submitted |
| `order_reminder` | Their reminder to order (may be moved to Marketing) | Customers | Submitted |
| `favorite_ready` | A favorite ready to check and send | Customers | Submitted |
| `favorite_auto_on` | A favorite now sends on its own | Customers | Submitted |
| `favorite_heads_up` | A favorite about to send | Customers | Submitted |
| `favorite_held` | A favorite held: the location already has an order that day | Customers | Submitted |
| `favorite_held_changed` | A favorite held: some products no longer sold | Customers | Submitted |
| `favorite_held_person` | A favorite held: who set it can no longer order there | Customers | Submitted |
| `favorite_not_sent` | A favorite not sent, with the reason | Customers | Submitted |
| `colleague_ordered` | A colleague sent an order | Customers | Draft |
| `colleague_changed` | A colleague changed an order | Customers | Draft |
| `colleague_cancel_asked` | A colleague asked to cancel an order | Customers | Draft |
| `colleague_cancel_withdrawn` | A colleague withdrew a cancel request | Customers | Draft |
| `invoice_taken_back` | The business took back an invoice | Customers | Draft |
| `payment_received` | A payment applied to an invoice | Customers | Draft |
| `payment_taken_off` | A payment taken off an invoice | Customers | Draft |
| `credit_issued` | A credit memo issued | Customers | Draft |
| `credit_voided` | A credit memo voided | Customers | Draft |
| `delivery_late` | The order not delivered by the end of its day | Customers | Draft |
| `payment_overdue` | An invoice past due | Billing contacts | Draft |
| `payment_still_overdue` | An invoice still past due, each week | Billing contacts | Draft |
