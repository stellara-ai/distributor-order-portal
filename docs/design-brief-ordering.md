# Design Brief: Ordering on a Phone

Confirmed by the owner on 2026-11-20. This is the brief for the design system and the client's ordering prototype, the current task in `build-plan.md`. Product facts are in `PRODUCT.md`; behaviour is in `build-spec.md`; reasons are in `decisions.md`.

## Who orders, and when

A chef or kitchen staff member at one of a client's locations. Some walk the cooler and storeroom with the phone in one hand, entering quantities as they count. Others sit down with a prepared count sheet and enter the order in one go. The same screens serve both.

Measured from two months of one business's invoices (2026-11-20): a location orders about every three days; an order holds about 25 products, up to about 60; about 70% of an order's products were also ordered by that location in the previous week; the catalog holds about 200 products; quantities are almost always whole numbers and often large (30, 35, 60).

## The flow: five screens

1. **Order, the first screen: "Your usual".** The products this location orders, grouped by category, always in the same order, so a walking chef learns where things are and a desk chef goes straight down the list. Each row shows the name, the unit, the price and the quantity ordered last time. Each row has a minus and a plus; tapping the number opens a number pad, because large quantities are common.
2. **Search and the full catalog.** One tap from the first screen. Finds a product in English or Spanish. Something not in the catalog becomes a note to the office and is never priced.
3. **Review.** The lines, the delivery date (defaulting to the next delivery day), a note to the office, the total, and Send.
4. **Confirmation.** What was sent, for which location, for which day.
5. **History.** Past orders with their status, and "order this again".

## The signature element

A bar fixed at the bottom, under the thumb, showing the number of products, the running total and the next step ("12 products · $418.50 · Review"). It updates as quantities change. The total is always in view and the next step never moves.

## Look

- **Ground:** light, with strong contrast. Kitchens are bright and the phone is read at arm's length.
- **Colour:** the business's colour carries the top bar and the main action. Everything else is neutral, with fixed colours for states (sent, waiting, problem).
- **Type:** one plain typeface for everything. Prices and quantities are large, in numerals that line up in columns.
- **Brand:** placeholder colours until the first business supplies its logo and colours; they are swapped in one place.

## States to design, not leave over

- A new location with no usual products yet: the screen opens on the catalog.
- No connection: the draft is saved on the phone and the screen says so.
- Send failed: retry, without creating a second order.
- A product without a price: it can be requested but not totalled.
- A user whose membership lists several locations: a location switcher at the top.

## On a desktop

Two columns: the product list on the left, the order summary pinned on the right in place of the bottom bar.

## What the prototype is

The real screens in this app, in English and Spanish, running on invented products and prices with no database behind them. The owner opens it on a phone, tries it and corrects it. The tenancy tables (task 1.7) follow, shaped by what the screens need.

Constraints that bind the build:

- Prototype data is invented and must not sit in a production path. No real client name, product price or person appears anywhere in the repository.
- Every string comes from the English and Spanish translation files.
- Mobile first and touch first, as written in `CLAUDE.md`: pressable things at least 44 by 44 points, nothing depends on hover, the main action within reach of the thumb. The 44-point minimum is open to being raised for kitchen use.
- Nuxt UI is to be proven on the login screen (task 1.9) before anything depends on it; the ordering screen is hand-built on Tailwind.

## Agreed sequence

1. **References from Mobbin**, three to five, in one sitting. Take them from wholesale and restaurant-supply ordering, stock-count apps, and the "reorder" flows of grocery apps, not from consumer shopping screens. Use them for patterns (a quantity stepper with a number pad, a sticky total bar, a review screen), never to copy one app's look. They refine this brief; they do not reopen it. A change to the brief is made on purpose and recorded in `decisions.md`.
2. **Impeccable's round of visual directions**, with those references as the bar. The owner approved running the skill's helper program (it downloads once and is checked against the checksums shipped with the skill).
3. **Build the prototype**, using the four UI skills named in `CLAUDE.md`: Impeccable, `mobile-native`, `emil-design-eng`, `break-ui`.
4. **The owner tries it on a phone** and corrects it.

## Where this stood on 2026-11-20

- Steps 1 to 3 had not started. The Mobbin plugin was installed but its server asked for a sign-in, which must be completed in an interactive Claude Code session (`/mcp`).
- No design code had been written.
