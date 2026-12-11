---
name: Distributor Order Portal
description: The count sheet a kitchen already fills in, made live, and the office list that answers it.
colors:
  # Light appearance. The brand and bar entries are fallbacks: a business sets its own (see Colors).
  on-brand: "#ffffff"
  brand: "#7c3aed"
  brand-text: "#7c3aed"
  brand-tint: "color-mix(in oklab, #7c3aed 7%, #f5f5f7)"
  brand-press: "color-mix(in oklab, #7c3aed 82%, black)"
  brand-edge: "#7c3aed"
  bar: "#f5f5f7"
  on-bar: "#1d1d1f"
  bar-press: "color-mix(in oklab, #f5f5f7 86%, black)"
  bar-edge: "color-mix(in oklab, #f5f5f7 90%, #1d1d1f)"
  ink: "#1d1d1f"
  muted: "#68686d"
  faint: "#68686d"
  line: "#e8e8ed"
  line-strong: "#d2d2d7"
  edge: "#86868b"
  "off": "#d2d2d7"
  ground: "#f5f5f7"
  well: "#eeeef1"
  tap: "#d2d2d7"
  chosen: "#ffffff"
  card-line: "#e4e4e9"
  track: "#e8e8ed"
  thumb: "#ffffff"
  key: "#e8e8ed"
  pill: "#e8e8ed"
  waiting: "#8a4b00"
  waiting-tint: "#fff3d6"
  ok: "#17663a"
  ok-tint: "#dff5e6"
  problem: "#b42318"
  problem-tint: "#fde8e6"
  new: "#0b4f9e"
  new-tint: "#e0edfb"
  by-office: "#0f5f66"
  by-office-tint: "#d9f2f2"
typography:
  headline:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.1667
    letterSpacing: "-0.006em"
  title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1.1875rem"
    fontWeight: 600
    lineHeight: 1.2105
  quantity:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1.3125rem"
    fontWeight: 600
    lineHeight: 1.1905
    letterSpacing: "-0.006em"
    fontFeature: "tnum"
  name:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.375
  price:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.375
    fontFeature: "tnum"
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.4706
  meta:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.2857
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "0.25rem"
  lg: "0.5rem"
  full: "9999px"
spacing:
  "1": "0.25rem"
  "1.5": "0.375rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "6": "1.5rem"
components:
  button-primary: { backgroundColor: "{colors.brand}", textColor: "{colors.on-brand}", typography: "{typography.body}", rounded: "{rounded.lg}", padding: "0.375rem 1.5rem", height: "3.25rem" }
  button-primary-active: { backgroundColor: "{colors.brand-press}" }
  button-primary-disabled: { backgroundColor: "{colors.well}", textColor: "{colors.faint}" }
  button-soft: { backgroundColor: "{colors.key}", textColor: "{colors.ink}", typography: "{typography.body}", rounded: "{rounded.lg}", padding: "0 1rem", height: "3rem" }
  button-outline: { backgroundColor: "{colors.chosen}", textColor: "{colors.brand-text}", typography: "{typography.body}", rounded: "{rounded.lg}", padding: "0 1rem", height: "3rem" }
  button-row-invoice: { backgroundColor: "{colors.chosen}", textColor: "{colors.brand-text}", typography: "{typography.meta}", rounded: "{rounded.lg}", padding: "0 0.5rem", height: "2.75rem", width: "6rem" }
  button-row-review: { backgroundColor: "{colors.chosen}", textColor: "{colors.waiting}", typography: "{typography.meta}", rounded: "{rounded.lg}", padding: "0 0.5rem", height: "2.75rem", width: "6rem" }
  button-row-view: { textColor: "{colors.muted}", typography: "{typography.meta}", rounded: "{rounded.lg}", padding: "0 0.5rem", height: "2.75rem", width: "6rem" }
  stepper-button: { backgroundColor: "{colors.key}", textColor: "{colors.ink}", rounded: "{rounded.lg}", size: "2.75rem" }
  quantity-entered: { textColor: "{colors.brand-text}", typography: "{typography.quantity}" }
  usual-pill: { backgroundColor: "{colors.pill}", textColor: "{colors.ink}", rounded: "{rounded.lg}", padding: "0 0.5rem", height: "2rem" }
  option-chosen: { backgroundColor: "{colors.brand}", textColor: "{colors.on-brand}", rounded: "{rounded.lg}" }
  card: { backgroundColor: "{colors.chosen}", rounded: "{rounded.lg}" }
  category-band: { backgroundColor: "{colors.well}", textColor: "{colors.muted}", typography: "{typography.meta}", padding: "0.75rem 1rem" }
  switch-chosen: { backgroundColor: "{colors.brand}", textColor: "{colors.on-brand}", rounded: "{rounded.lg}", height: "2.75rem" }
  filter-chosen: { backgroundColor: "{colors.thumb}", textColor: "{colors.ink}", rounded: "{rounded.lg}", height: "2.75rem" }
  input-search: { backgroundColor: "{colors.key}", textColor: "{colors.ink}", typography: "{typography.body}", rounded: "{rounded.lg}", height: "3rem" }
  flag-late: { backgroundColor: "{colors.problem-tint}", textColor: "{colors.problem}", typography: "{typography.label}", rounded: "{rounded.lg}", padding: "0.125rem 0.5rem" }
  flag-cancel: { backgroundColor: "{colors.problem}", textColor: "{colors.ground}", typography: "{typography.label}", rounded: "{rounded.lg}", padding: "0.125rem 0.5rem" }
  flag-needs-price: { backgroundColor: "{colors.waiting-tint}", textColor: "{colors.waiting}", typography: "{typography.label}", rounded: "{rounded.lg}", padding: "0.125rem 0.5rem" }
  flag-changed: { backgroundColor: "{colors.by-office-tint}", textColor: "{colors.by-office}", typography: "{typography.label}", rounded: "{rounded.lg}", padding: "0.125rem 0.5rem" }
  flag-note: { backgroundColor: "{colors.key}", textColor: "{colors.muted}", typography: "{typography.label}", rounded: "{rounded.lg}", padding: "0.125rem 0.5rem" }
---

# Design System: Distributor Order Portal

## Overview

**Creative North Star: "The Order Guide"**

The count sheet the kitchen already fills in, made live. A list of products in a fixed order, a printed column for the usual quantity, an empty column to fill in, and a total that is always in view. Filling in a line turns its number the business's color, so a glance down the column shows what is done. The office reads the same paper from the other side: a list of orders, and beside each one the single thing to do next.

The ambition is precision and restraint. Premium means fast and obvious: large targets, readable prices, few steps, and layouts that work equally well in Spanish and English. White cards sit on a cool light grey, with a soft shadow and a hairline. Everything is neutral except the main action, what has been entered or chosen, the business's bar where it sets one, and a small set of fixed state colors.

One system serves two surfaces. Ordering (`src/features/ordering/presentation`) is touch first, used one-handed in bright, wet kitchens. The office (`src/features/office/presentation`) is mobile first too, with a denser two-pane desk. Shared components are in `src/shared`; tokens are in `src/assets/main.css` and `src/shared/brand.ts`.

**Decided (2026-11-24):** the colors, type sizes and weights, shadows and the single corner radius. **Still open:** the icon set, and a proper motion pass at the end of the phase. The office's sliding filter pill and its pinned buttons are on trial. The system font stays until a typeface is chosen: Apple's own is not licensed for the web.

**Key Characteristics:**
- A cool light ground with white cards, and dark and high contrast appearances.
- Each business's colors arrive as variables; Stellara's electric violet (#7c3aed) is only the base.
- Rows in cards under quiet headings, with numbers that line up in columns.
- One corner radius, two weights, one soft shadow.
- The total and the next step stay pinned together.

## Colors

Neutral greys and ink, one business color, and state colors that mean the same thing for every business.

### Primary
Six CSS variables carry a business's colors. They come from the database with the session, through `applyBrand` in `src/shared/brand.ts`, which accepts only six-digit hex codes and drops anything else. A variable that is not set uses the base, so a business may set only some of them.

| Business variable | Base when not set | Becomes | Used for |
|---|---|---|---|
| `--business-primary` | Stellara's electric violet (`brand`) | `--brand-primary` | Source of every brand derivation |
| `--business-on-primary` | `on-brand` | `--brand-contrast` | Text and icons on the brand color |
| `--business-bar` | the page's `ground` | `--brand-bar`, light and high contrast | Top bar and phone status bar |
| `--business-on-bar` | `ink` | `--brand-on-bar`, light and high contrast | Text and icons on the top bar |
| `--business-bar-dark` | the page's `ground` | `--brand-bar`, dark | Top bar in dark |
| `--business-on-bar-dark` | `ink` | `--brand-on-bar`, dark | Text and icons on it |

What the stylesheet derives, mixed in OKLab:

| Role (utility color) | Light | Dark | High contrast |
|---|---|---|---|
| Solid actions and chosen options (`brand`) | primary | primary | 62% primary, rest black |
| Brand-colored text and numbers (`brand-text`) | primary | 55% primary, rest white | 62% primary, rest black |
| Border of an outlined action (`brand-edge`) | as `brand-text` | as `brand-text` | as `brand-text` |
| Selected and open rows (`brand-tint`) | 7% primary on ground | 24% primary on `chosen` | 14% primary on white |
| Pressed action (`brand-press`) | 82% `brand`, rest black | same | same |
| Pressed bar control (`bar-press`) | 86% bar, rest black | same | same |
| Dividers in the bar (`bar-edge`) | 90% bar, rest ink | same | same |

- **Bar and action are separate.** A business may have a strong bar, a pale one, or none of its own.
- **Set the pairs together.** A primary without its on-primary gets white text; a bar without its on-bar gets ink. Neither is checked for contrast.
- **Check a new brand in high contrast.** The 62% mix is meant to reach 7:1 on white; a very light business color can fall short.
- `brand` is for fills, `brand-text` for text. They differ in dark, so never set text in `brand`.
- The prototype business ("Mercado") sets a name and no colors, so it shows the base.

### Neutral
- **Ink** (`ink`): text and icons. **Muted** (`muted`): secondary text, and **Faint** (`faint`): an untouched zero and text on a disabled button. They are the same grey today, and both reach 4.5:1 on every neutral fill.
- **Ground** (`ground`): the page. **Chosen** (`chosen`): a card, a sheet's outlined control, a keypad key. **Card line** (`card-line`): the 1px line round a card.
- **Well** (`well`): hover, a card's heading, the facts of an order, disabled fills, skeletons. **Tap** (`tap`): a pressed neutral control.
- **Key** (`key`): the soft fill of steppers, secondary buttons and search. **Pill** (`pill`): the usual quantity on a phone.
- **Track** and **Thumb** (`track`, `thumb`): the office's filters. The chef's switch uses the track with a `brand` pill.
- **Line** (`line`): rules between rows. **Strong line** (`line-strong`): under column headings and between facts.
- **Edge** (`edge`): the border of a field that is typed in, and of a neutral outlined button. **Off** (`off`): a switched-off stepper's sign.
- **Key edge** (`key-edge`): nothing, except in high contrast, where it draws the line round a soft fill.

### States
- **Waiting, amber** (`waiting`): needs a person before it can finish. No price, requests, Review, offline, a send being settled.
- **Problem, red** (`problem`): late, a cancel request, failures, removals.
- **OK, green** (`ok`): invoiced, and success notices.
- **New, blue** (`new`): the "Sent" and "New" badges.
- **By office, teal** (`by-office`): a line the office changed or added, and the Changes flag.

Each state has a `-tint` for its ground. State text sits on its own tint or on a neutral ground. Solid amber or red with `ground` text is reserved for the action that carries that state ("Invoice without price", "Cancel order") and the Cancel flag.

### Appearances
Each person chooses Automatic (follows the phone), Light, Dark or High contrast. `src/shared/appearance.ts` sets `data-theme` on the root. Components use token utilities. Where high contrast needs a different shape, not just another color, they use the `hc:` variant.

Dark is for indoors and at night: a black page with lighter cards. High contrast is for bright sun and low vision, and for a kitchen that wants everything bolder: black text, no grey text, lines round soft fills, small capitals on headings, no shadows, and heavier weights. The frontmatter holds the light values; these replace them:

| Token | Dark | High contrast |
|---|---|---|
| `ink` | #f5f5f7 | #000000 |
| `muted`, `faint` | #a1a1a6 | #1a1d21 |
| `line` | #333336 | #62625d |
| `line-strong` | #424245 | #000000 |
| `edge` | #86868b | #5f5f5a |
| `off` | #424245 | #c9c7c1 |
| `ground` | #000000 | #ffffff |
| `well` | #161617 | #edece8 |
| `tap` | #424245 | #d1cfc9 |
| `chosen` | #1d1d1f | #ffffff |
| `card-line` | #333336 | as `line` (cards use `line`) |
| `track`, `thumb` | #161617, #333336 | #edece8, #ffffff |
| `key` | #333336 | #ffffff, with `key-edge` #5f5f5a |
| `pill` | #333336 | #d1cfc9 |
| `waiting`, `waiting-tint` | #f6c46e, #33270f | #5c3200, light tint |
| `ok`, `ok-tint` | #7fdc9d, #11301e | #0b4424, light tint |
| `problem`, `problem-tint` | #ff9b91, #3a1613 | #8a130b, light tint |
| `new`, `new-tint` | #8ec5ff, #10294a | #073570, light tint |
| `by-office`, `by-office-tint` | #7fdbe0, #0d3134 | #0a4146, light tint |

`src/app/__tests__/stylesheet.spec.ts` holds the contrast of `edge`, `tap`, `key` and every state on its tint. Run it after changing any of them. The soft fills are close to the page on purpose (`key` is 1.22:1 on a card, 1.12:1 on the ground), so the sign or word in them carries the meaning; try any new one in bright light.

### Named Rules
**The Business Variable Rule.** No screen names a brand hex. Use `brand`, `brand-text`, `brand-tint`, `bar` and their partners, so the next distributor needs no code change.

**The Filled-In Rule.** A quantity in the business's color is in this order. The usual quantity is grey text or a grey pill, never the business's color.

**The Flags Rule.** On the office's flags, color means someone must act (Late, Cancel, No price, Request) or that the order changed (Changes, teal). Status is muted text and a note is neutral. New is said only under All; elsewhere the row's button says it.

**The Same Badge Rule.** Sent, Invoiced, Delivered and Canceled look the same to the chef and the office: blue, green, neutral, neutral.

**The Never Color Alone Rule.** Every flag has an icon and a word. In the office's table a note is an icon alone, named for a screen reader and on hover. A day that already has an order has a dot and is announced; a chosen option is also announced (`aria-pressed`, `aria-checked` or `aria-current`).

**The Edge Rule.** The border of a field reaches 3:1 against `ground` and `well` in every appearance. Rules between rows, and the line round a card, stay lighter.

## Typography

**Font:** the system sans (`--font-sans`), one family for everything: SF on Apple devices, the device's own elsewhere. Load no web font: it would mean a request to another service and nothing offline.

**Character:** plain and legible at arm's length. Hierarchy comes from size, ink and two weights: 400 to read, and 600 for names, totals and what has been entered. Sizes and line heights follow the scale measured on apple.com. High contrast raises the weights to 600 and 650.

### Hierarchy
- **Headline** (600, 1.5rem over 1.75rem): the total beside the main action (tabular), an order's number, the location on the open order. The office's desk title is 1.75rem, and so is the open order's location from `wider`.
- **Title** (600, 1.1875rem over 1.4375rem): bar titles, sheet titles, the order panel's heading. The chef's desk path is 1.375rem.
- **Quantity** (600, 1.3125rem, tabular): the number between minus and plus, and the pad's keys. From a million up it is a fixed 17px, so it fits between the buttons at every text size.
- **Name** (600, 1.0625rem, 1.375): product names; 1rem on phones, so fewer wrap. In office lists a new order's location is `strong`.
- **Price** (400, 0.9375rem, tabular): unit prices. It never breaks across lines.
- **Body** (400, 1.0625rem over 1.5625rem): reading text and **button labels**, which are 400 (600 in high contrast).
- **Meta** (400 or 600, 0.875rem over 1.125rem): secondary text. Units are 0.8125rem on phones.
- **Label** (`quiet-label`, 400, 0.8125rem, muted): column headings and small headings, in plain case. High contrast makes them 0.75rem small capitals. Flags are 0.75rem (600); the chef's status badges 0.875rem.

### Text sizes
The person chooses Standard, Large (root 112.5%) or Largest (root 125%), set as `data-text-size`. Sizes, row heights and the desk breakpoints are in rem, so they follow. Inputs are never below 16px, or iOS zooms.

### Named Rules
**The Lined-Up Numbers Rule.** Prices, quantities, totals and times use tabular figures (the `tabular` utility). In a column, amounts are right-aligned.

**The Whole Name Rule.** A product name wraps and is never cut off, at any text size, in either language. In the office's desk table only, a location may end after two lines and the client after one, with the full text in the open order and on hover.

**The Plain Number Rule.** Order numbers are written without a #.

## Layout

Lists, not dashboards. A phone has a bar, the content, and one bar pinned under the thumb. Anything wider spends its room on columns, not on stretching rows.

- **Gutters:** 1rem on phones; a list's cards sit 0.375rem from the edge there, so the text inside lines up with the gutter. 1.25 to 2rem for desk panes.
- **Cards:** product categories, the chef's orders by day, the order panel, the office's workspace, and each order in the office's phone list.
- **Ordering:** up to 112.5rem wide, as the office desk (owner, 2026-12-11: use the width). On a desk, the list and a 22rem panel (26rem from `wide`); the panel replaces the bottom bar and sticks. Picture cards sit in a grid measured on the list: two, three from 34rem, four from 46rem.
- **Office desk:** up to 112.5rem wide. One card holding the order table and the open order, which takes 22 to 30rem (36vw between); below `wide`, 20 to 30rem (34vw). The panes scroll by themselves and the page does not.
- **Office phone:** one order at a time with a progress card, "All orders" one tap away, the action bar pinned at the bottom.
- **Review:** no location line (the bar and the Send button have it); day and time first, folded to one line on a phone or tablet; then the products, the note and "Add product".

### Breakpoints

| Name | Width | What changes |
|---|---|---|
| phone | under 640px (screen) | Tighter rows and cards: a phone shows as many rows as it can |
| tablet | 640px (screen) | Price gets its column; sheets become centred dialogs; photos may show |
| tablet wide | 768px (screen) | Unit gets its column, at standard text only; the switch and the search share a line |
| `desk` | 62.5rem (app) | Two panes, order table, summary panel |
| `wide` | 81rem (app) | The office's title, filters and search on one line; full spacing in the table |
| `wider` | 91rem (app) | Roomier panes; the open order's name grows |
| `widest` | 110rem (app) | The table's flags share a line |

App widths are container queries on `#app`, measured in the chosen text size, so larger text reaches the desk later. `src/shared/useDesk.ts` measures the same `desk` width in code; keep the two in step. The office's search field is a placeholder, shown from 86rem. Lists that sit in a column have their own container (`olist`): the unit column and the chef's order rows follow it, not the screen.

### The order list's columns
Phone: Product, Usual (3rem), Qty (9rem), with unit and price under the name. From 640px: Product, Price (5.5rem), Usual, Qty. From 768px, where the list itself is 44rem or more: Product, Unit (9rem), Price, Usual (3.5rem), Qty. Header and rows share one grid, so they always line up. Under 360px the name takes the first line and the controls the next.

On a phone with larger text, plus and minus stay a fixed 48px while the number between them grows. At Large the usual quantity moves under the price ("Usual: 3"). At Largest the name takes its own line and price, usual and quantity share the next.

### Named Rules
**The Pinned Total Rule.** The total sits beside its main action and neither moves as the order changes. A total that leaves something out says "so far" beside the action, and "Partial" in the office's table.

**The Phone Rows Rule.** Decoration never costs a phone a row. Roomier spacing starts at 640px.

**The 44 Point Rule.** Anything pressable is at least 2.75rem in both directions, on every width. Main buttons are 3.25rem; keys and secondary buttons 2.75rem or 3rem. A smaller drawing, such as the usual pill, sits inside a full-size target.

**The Rem Rule.** Size in rem, so text size carries everything. The exceptions are the larger-text controls above, which are fixed on purpose.

## Elevation & Depth

Depth says one thing: this is a card, this floats, or this button can be pressed. Rows have none.

### Shadow Vocabulary
- **Card** (`--shadow-card`, `2px 4px 12px rgb(0 0 0 / 0.08)`): with a 1px `card-line`. High contrast drops the shadow and draws `line`.
- **Float** (`--shadow-float`, `3px 5px 30px rgb(0 0 0 / 0.22)`): sheets, dialogs, drawers, the notice with Undo.
- **Chosen** (`--shadow-chosen`, `0 1px 2px rgb(0 0 0 / 0.12)`): the pill of a switch or filter, a keypad key.
- **Raised** (`--shadow-raised`, `0 1px 2px` at 14% over `0 1px 1px` at 6%; in dark a faint light top edge, none in high contrast): every primary, soft and outline button, through the one `raised` utility, which drops the lift while pressed and when disabled. Flat: keypad keys, plus and minus, buttons inside a row (the table's Invoice, Review, View), the unchosen choices of a switch or filter, buttons that are only an icon or words, tags and badges.
- **Bar** (`--shadow-bar`, a 1px line at 8%): above the pinned bar, which is slightly see-through with a blur.
- **Lift**: a main button under the mouse gains a soft shadow of the brand color.
- **Sheet backdrop**: black at 45%.

Surface styles (`ui-card`, `ui-segmented`, `ui-bottom-bar` and the rest) live in the components layer, so a class on the element itself always wins. Keep them there: unlayered, they once hid each business's bar color.

### Motion
Small, and nothing makes a person wait. Reduced motion stops all of it.

- **Press:** 0.985 scale, 120ms (`pressable`).
- **Hover:** a veil of the control's own text color, 8% (14% on a main button), 120ms, over whatever fills it. Only with a mouse, so it never sticks after a tap. The chosen half of a switch does not react. Where the drawing is smaller than its target, the drawing answers (`pressable-inside`).
- **Switch:** the chef's pill slides 320ms, ease-out, when tapped; the office's filter pill 200ms where the filters sit in one row (on trial). By keyboard both move at once. **The list itself always changes at once.**
- **Overlays:** dialogs and sheets 220ms, drawers 260ms, from the side they occupy. Screens slide 14px; on a phone, opening an order pushes it in like a native screen.
- **Instant:** choosing days, times and rows, plus and minus, category shortcuts.

## Shapes

One radius: **0.5rem (`rounded-lg`)** for cards, buttons, fields, tabs, sheets, chips and badges. Sheets that rise from the bottom round only their top corners. A switch's knob is 0.25rem, so it sits evenly in its track. Circles are for circles: dots on calendar days, the spinner, the scroll thumb. A selected past order is square in high contrast.

A chosen row, the office's and the chef's, has `brand-tint` and a 4px `brand-text` mark inside its left edge (`ui-chosen`, `ui-chosen-row`), so nothing shifts; never a thin outline. A chosen rounded card (the office's phone list, the driver's stops, the choices in a drawer) has the `brand-tint` fill alone (`ui-chosen-card`): the mark would bend round its corners. In high contrast it gets a 2px `brand-text` outline. A row reached by the keyboard looks the same, and the arrow keys draw nothing more; high contrast adds a thin outline. A product being edited is tinted.

Dotted underlines mean "this word can be pressed": sortable headings on hover (always in high contrast), and the sender's name in high contrast.

Scroll bars, where there is a mouse, are a slim thumb without a track, shown while scrolling or pointed at; always in high contrast. The foot of a scrolling pane fades while there is more below.

Icons are one set in `src/shared/AppIcon.vue`: a 24-point grid, 1.75-point round strokes, the current text color, decorative by default. The set is current, not decided. Add to it rather than mixing in another.

## Components

Ordering, the number pad and the office screens are hand-built on Tailwind. All strings come from the translation files.

### Buttons
Quiet and large; the label says exactly what happens, in regular weight.
- **Primary:** `brand` fill, `on-brand` text, 3.25rem high. It may carry a second, smaller line (Send names the location). Pressed `brand-press`; disabled `well` with `faint` text.
- **Soft:** `key` fill, ink text, no line. The second button, and "Add product".
- **Outline:** `chosen` fill, a 1px `brand-edge` (or `waiting-edge`, `edge`) and text in the same color; ink for `edge`.
- **Attention:** amber fill for "Invoice without price", amber outline for Review and "Set price". Red fill or red words for cancelling and removing.
- **Stepping back:** when something must be dealt with first, the usual main action becomes an outline. A late order's Invoice is outlined and Change day is solid.
- **Lift:** primary, soft and outline buttons carry the Raised shadow (the `raised` utility), gone while pressed.
- **Focus:** 3px `brand-text` outline, 2px offset; inside a card or table it is drawn inside, so nothing clips it. On the bar it takes the bar's text color.

### Quantity and number pad (signature)
Minus, number and plus in a 9rem group; the keys are soft fills. Off controls go pale (`off`). Tapping the number opens the pad inside the row: the row tints, the number gets a 2px ring, the keys turn white, the rest of the list keeps its place, and the last key is the solid Done. The office's line editor uses the same pad, and prices fill from the right.

### Usual quantity (signature)
One tap copies the usual into the order. On a phone: a 2rem `pill` with ink text. From 640px: muted text, underlined in high contrast. Once the quantity is already the usual it rests as plain grey, without pill.

### Order bar and summary panel (signature)
Count, total and next step at the bottom of phones and tablets; on a desk, a card listing the lines. The count opens the order in hand in a drawer. What became of a send shows directly above it.

### Product rows
Cards per category under a `well` heading, with a column header that sticks. Photos are optional, 3rem squares, from 640px only; phones show none, and a missing one leaves an empty tile.

### Switch (`PillTrack`)
Two equal halves on a `track`, with one `brand` pill: Your usual and All products, Upcoming and Past. Links or buttons, the same classes. Use it for any choice between two.

### Office filters
Four choices on a `track`, the chosen one a white `thumb`. One row from 36rem of app width; two rows of two on a phone. Counts are plain; a late count is red.

### Order table (office desk)
Location over client, order number, expected delivery over its time (red when late), status and flags, total over "Partial", and the action. Who sent it, when, its products and its note are in the open order. The action is Invoice (brand outline), Review (amber outline) or View (muted words, no outline), at least 6rem wide, pinned to the right edge. The pinning is a trial. Headings sort; Status sorts only where statuses mix. Below `wide` the spacing tightens and the action loses its arrow, so nothing scrolls sideways at 1024.

### Your orders (chef)
Upcoming in a card per delivery day, Past per month. One line an order: number, time, products, total, badges; two lines on a phone. A row opens the order in the panel on a desk, or in a drawer that holds its buttons. The open order keeps its number, status and close button on top, and its total over Change and Order again, side by side, at the bottom; the rest scrolls, without photos on a phone. Up and down move through the orders, right goes into the open one, left or Escape comes back, as in the office.

### Flags and badges
Flags (`OrderFlags.vue`): a 14px icon and a word or two on a soft fill, 0.75rem. Late: red. Cancel: solid red. No price and Request: amber. Changes: teal. Note: neutral, its icon alone in the table. A line the office touched has its own flag (`LineChangeFlag.vue`): teal if changed or added, red if removed, filled only in high contrast. Lines without a price keep an amber ground.
Badges (`OfficeStatusChip.vue`, `OrderStatusChips.vue`): the status on its tint. The office's Invoiced and Delivered say when, underneath.

### Options and calendar
- **Chosen day, time or setting:** solid `brand`, against soft fills. Decided; keep it solid.
- **Delivery day:** five tiles and "Another date", two rows of three on a phone. A day picked from its calendar shows in that tile; the days with a tile are off in the calendar.
- **Category shortcuts:** soft fills that scroll sideways and jump to the category.

### Inputs / Fields
Search is a soft fill with a leading icon and its own clear button. A field that is typed in has an `edge` border. A 3px `brand-text` ring on focus. Hint text is `muted`. Errors are a red 600 line beside the action; a wrong field takes a `problem` border.

### Sheets, dialogs and drawers
Native dialogs: rising from the bottom on a phone, centred (28rem at most) from 640px. Drawers come from the right, full width on a phone and 26rem beyond. Title, close button, a line, then content. Closing works by Escape, by the button and by tapping outside. Short questions are centred at 24rem. Where the answer would undo, discard or cancel, the safe answer comes first.

### Navigation
The bar is one row, with no line under it (high contrast keeps one) and no logo, on any screen or width. On a desk it starts with the business's name. Ordering: back when there is one, the location, cart when relevant, settings, orders; the title shows only on a desk, as a path. Office: back, the title, settings; from `wide` the orders title moves into the page. The phone's status bar takes the bar's color.

### Notices
Full-width tinted strips (amber offline, red not saved) or tinted blocks with an icon, at the place they concern. After invoicing, an inverted notice (ink ground) offers Undo.

## Do's and Don'ts

### Do:
- **Do** use the token utilities (`bg-brand`, `text-brand-text`, `border-card-line`, `bg-key`), so every business, appearance and text size works at once.
- **Do** check each screen at 320px and at phone, tablet and desk widths, in Spanish, at Largest, and in all three appearances.
- **Do** show the price before anything is sent, in ink, with the unit in muted text.
- **Do** put color where something needs a person, and leave the rest of the office's list in grey.
- **Do** use the fewest clear words in both languages, and size shared controls for the longer one.

### Don't:
- **Don't** write a business's colors, logo or name into code, styles or this file. They come from the database.
- **Don't** color the usual quantity, or the office's status and notes.
- **Don't** put a logo in a top bar.
- **Don't** turn order or product lists into a grid of cards or a status board. A card holds a list; it is not a tile.
- **Don't** add another radius, weight or shadow.
- **Don't** use `line` for a field's border.
- **Don't** rely on hover, animate a list, or add motion that delays an action.
- **Don't** load a web font or any other file from an outside service.
