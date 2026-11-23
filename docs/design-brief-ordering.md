# Design Brief: Ordering on a Phone

Confirmed by the owner on 2026-11-20. This is the brief for the design system and the client's ordering prototype, the current task in `build-plan.md`. Product facts are in `PRODUCT.md`; behaviour is in `build-spec.md`; reasons are in `decisions.md`.

## Who orders, and when

A chef or kitchen staff member at one of a client's locations. Some walk the cooler and storeroom with the phone in one hand, entering quantities as they count. Others sit down with a prepared count sheet and enter the order in one go. The same screens serve both.

Measured from two months of one business's invoices (2026-11-20): a location orders about every three days; an order holds about 25 products, up to about 60; about 70% of an order's products were also ordered by that location in the previous week; the catalog holds about 200 products; quantities are almost always whole numbers and often large (30, 35, 60).

## The flow: five screens

1. **Order, the first screen: "Your usual".** The products this location orders, grouped by category, always in the same order, so a walking chef learns where things are and a desk chef goes straight down the list. Each row shows the name, the unit, the price and the usual quantity. Each row has a minus and a plus; tapping the number opens a number pad, because large quantities are common. "Your usual" holds every product the location ordered in the last four weeks; "Usual" is the quantity ordered most often in those four weeks (a day's orders added up and counted once; between quantities ordered equally often, the more recent). Products added from the full list, and requests to the office, show in a group at the top ("Added from the full list"), so everything in the order is on this screen. A "Browse all products" button ends the list.
2. **Search and the full catalog.** One tap from the first screen. Finds a product in English or Spanish. The full list keeps its categories, sorts the products A to Z within each by their name in the screen language, and has a row of shortcuts that jump to a category. Something not in the catalog becomes a note to the office and is never priced.
3. **Review.** The lines, the delivery date (defaulting to the next delivery day), a note to the office, the total, and Send.
4. **Confirmation.** What was sent, for which location, for which day.
5. **History.** Past orders with their status, and "order this again".

## The signature element

A bar fixed at the bottom, under the thumb, showing the number of products, the running total and the next step ("12 products · $418.50 · Review"). It updates as quantities change. The total is always in view and the next step never moves.

## Look

- **Ground:** light, with strong contrast. Kitchens are bright and the phone is read at arm's length.
- **Colour:** the business's colour carries the top bar and the main action. Everything else is neutral, with fixed colours for states (sent, waiting, problem).
- **Type:** one plain typeface for everything. Prices and quantities are large, in numerals that line up in columns.
- **Brand:** the business's colours and logo come from the database with the session; until a business sets them, Stellara's brand is the default. The top bar has its own colour, so a business whose logo is made for light backgrounds can have a light bar while its buttons stay strong. For the first business: an Ivory bar with its light logo (the symbol on phones, the full word mark from tablet width) and Warm Brown text, and Leaf Green for main actions and entered quantities.

### Direction: the Order Guide (chosen 2026-11-20)

The count sheet the kitchen already fills in, made live. Chosen by the owner from Impeccable's round of directions; the first-screen sketch is `.impeccable/mocks/decision/model-pick.html` (kept on the builder's machine, not committed).

- **The signature:** the usual quantity is shown in grey with a dotted underline (on a phone, dark text on a soft grey pill), and a tap copies it into the order (it rests as plain grey text, without the underline or the pill, once the quantity is the usual); a quantity entered this time turns the business's colour, so a glance down the column shows what is filled.
- **First screen, top to bottom:** the brand top bar in one row (location, tap to switch; settings; past orders; no visible title, since the switch shows which list is open; the delivery day is shown and chosen on Review only), a two-part switch between "Your usual" and "All products", search, a column header that stays in place while scrolling, category bands in the business's fixed order, then the product rows.
- **Rows on a phone:** the header is Product · Usual · Qty, and the product cell always stacks name, unit and price, in that order, so every row reads the same way; about five to six products show above the bottom bar. From tablet width up the price has its own column (Product · Price · Usual · Qty), and from desktop width the unit does too.
- **The number pad opens inside the row:** tapping a quantity grows that row to show the pad; the rest of the list stays in place and the product stays in view.
- **Long names and Spanish:** a product name wraps and is never cut off. On a phone a long Spanish name can take three or four lines; the office is asked to keep catalog names short.
- **On a desktop:** the extra width goes to the columns, with the summary pinned on the right.
- **Settings:** a sheet from the top bar holds the person's own choices: the screen language (each language named in itself) and "Open on", the list the app opens on ("Your usual" by default, or "All products"). The preference applies only when the app opens; the switch always reaches either list. A location with no usual list opens on all products whatever the preference.
- **Appearance and text size (person's own settings):** Automatic (follows the phone, the default), Light, Dark, and High contrast (light ground, black text, no grey text, strong lines, brand colours darkened to at least 7:1); text size Standard, Large or Largest. Dark mode uses the business's dark-background logo and bar colours when it has them. On a phone at Large and Largest the plus and minus buttons stay a fixed 48 points while the text grows: at Large the row stays on one line and the usual quantity moves under the price ("Usual: 3"); at Largest the product name takes its own line, and the price, Usual and the quantity controls share the line below; the unit grows less than the name there, so more products fit. Wider screens at those sizes move the unit back under the name.
- **Product photos:** optional, added by the business. On tablets and desktops, once any product has a photo, every row keeps a small square slot so names line up; a product without one shows an empty tile. Phones show no photos.

## States to design, not leave over

- A new location with no usual products yet: the screen opens on the catalog.
- No connection: the draft is saved on the phone and the screen says so.
- Send failed: retry, without creating a second order.
- A product without a price: it can be requested but not totalled.
- A user whose membership lists several locations: a location switcher at the top. Review shows the location in large type and the Send button names it; before the order goes, these users confirm the location in a sheet that shows it in large type, with focus starting on "Go back". Users with one location never see the switcher or the sheet.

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

1. ~~**References from Mobbin**~~ Dropped on 2026-11-20 (Mobbin's search from Claude Code needs a paid plan; see `decisions.md`). Originally: three to five, in one sitting. Take them from wholesale and restaurant-supply ordering, stock-count apps, and the "reorder" flows of grocery apps, not from consumer shopping screens. Use them for patterns (a quantity stepper with a number pad, a sticky total bar, a review screen), never to copy one app's look. They refine this brief; they do not reopen it. A change to the brief is made on purpose and recorded in `decisions.md`.
2. **Impeccable's round of visual directions**, judged against this brief (done 2026-11-20: the Order Guide, above). The owner approved running the skill's helper program (it downloads once and is checked against the checksums shipped with the skill).
3. **Build the prototype**, using the four UI skills named in `CLAUDE.md`: Impeccable, `mobile-native`, `emil-design-eng`, `break-ui`.
4. **The owner tries it on a phone** and corrects it.

## Where this stood on 2026-11-20

- Step 1 (Mobbin) was dropped and step 2 done: the owner chose the Order Guide, with the number pad inside the row.
- Step 3 is built: the five screens in `src/features/ordering`, on invented data, in English and Spanish, with the owner's corrections of the day recorded in `decisions.md` (four-week usual list, switch and Open on setting, location confirmation, photos on wider screens only, Stellara default and business branding, appearance and text size, Spanish short forms).
- Next: the owner tries it on a phone (`npm run dev -- --host`, then the computer's address on the same Wi-Fi) and corrects it; then Impeccable's finish review and DESIGN.md; then task 1.7. Look-and-feel polish (typeface, icons, depth, animation) is not decided yet.
