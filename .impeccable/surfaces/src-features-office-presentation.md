---
version: 1
slug: "src-features-office-presentation"
primary_target: "src/features/office/presentation"
related_targets: []
---

## Surface

The office's orders inbox, order view and Confirm. Mode: Operate. Users: the distributor's office at a desk, and the owner on a phone. Job: see what came in, check what needs a look, confirm. Invoicing and printing come with slice 2; automatic confirming and printing (autonomy levels 2 and 3) with phase 4.

## Direction contract

THESIS: One order list, two working rhythms. A desk gets the office's spreadsheet: every order a row, sortable and filterable, beside the open order. A phone gets the owner's routine: the next order to confirm, full screen, one action. It refuses the category's card grid of orders and its status kanban.

OWN-WORLD: The Order Guide world already built for ordering: light ground, the business's bar colour and logo, one plain sans with tabular figures, thin row rules, category-style bands, brand green for the main action and entered quantities, fixed state colours (waiting amber for New, ok green for Confirmed, problem red only for failures).

STORY: The office sees tomorrow's truck first, spots the orders that need a look (requests to the office, products without a price), confirms the rest quickly, and can find any order by sorting or filtering.

FIRST VIEWPORT: Desk (1,024 px and up): brand bar with logo, "Orders" and settings; left pane a filter row (Needs confirming · Needs a look · Confirmed · All) and the order table (Location and client, Delivers, Products, Total, Notes, Status), sorted by delivery day with new first; the selected row tinted; right pane the open order with its lines and the Confirm button pinned at its foot. Phone: brand bar; "Next to confirm · 3 of 8" with a progress bar; the current order full width; a fixed bottom bar with Skip and Confirm and next under the thumb; "All orders" one tap away.

FORM: Order table on desks, Confirm and next on phones (owner's hybrid of the dealt structures, lead: the order table). seed:2c0735e873e077e7

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints

Touch targets at least 44 points on every width; keyboard usable on a desk (arrow keys move the selection, Enter confirms the open order). Same sort on both: delivery day, then New before Confirmed, then oldest sent first. Confirming twice is harmless. English and Spanish; Spanish uses its shortest natural forms. Invented data only.
