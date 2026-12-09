# WhatsApp templates

Every WhatsApp message the app sends, one row per template. A business may start a WhatsApp only with a template Meta approved for its account (`whatsapp.md`), so this is the full list of what goes out on WhatsApp. The texts themselves are in `supabase/functions/_shared/core/whatsapp.ts`.

Keep it current: add a row when a template is drafted, change its status when it is submitted, approved or rejected. A test fails when the app sends a template that is not here as Approved.

Status: **Draft** (written, not sent to Meta), **Submitted** (in Meta's review), **Approved**, **Rejected** (with Meta's reason). Category Utility, English and Spanish, ending in a button that opens the page in the app, unless the row says otherwise.

## LAMO Distributor (WhatsApp account of the portfolio "LAMO Distributor Corp")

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
