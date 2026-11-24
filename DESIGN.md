---
name: Distributor Order Portal
description: The count sheet a kitchen already fills in, made live, and the office list that answers it.
colors:
  # Light appearance. The brand and bar entries are fallbacks: a business sets its own (see Colors).
  on-brand: "#ffffff"
  brand: "#7c3aed"
  brand-text: "#7c3aed"
  brand-tint: "color-mix(in oklab, #7c3aed 9%, #ffffff)"
  brand-press: "color-mix(in oklab, #7c3aed 82%, black)"
  bar: "#7c3aed"
  on-bar: "#ffffff"
  bar-press: "color-mix(in oklab, #7c3aed 86%, black)"
  bar-edge: "color-mix(in oklab, #7c3aed 90%, #17191c)"
  ink: "#17191c"
  muted: "#586170"
  faint: "#6b7280"
  line: "#e3e6ea"
  line-strong: "#17191c"
  edge: "#7f8793"
  "off": "#e3e6ea"
  ground: "#ffffff"
  well: "#f3f5f7"
  tap: "#dfe4ea"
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
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.5556
  quantity:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.4
    fontFeature: "tnum"
  name:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.375
  price:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.375
    fontFeature: "tnum"
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4286
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.3333
    letterSpacing: "0.025em"
rounded:
  sm: "0.25rem"
  md: "0.375rem"
  lg: "0.5rem"
  xl: "0.75rem"
  2xl: "1rem"
  full: "9999px"
spacing:
  "1": "0.25rem"
  "1.5": "0.375rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "6": "1.5rem"
components:
  button-primary: { backgroundColor: "{colors.brand}", textColor: "{colors.on-brand}", typography: "{typography.title}", rounded: "{rounded.xl}", padding: "0.375rem 1.5rem", height: "3.25rem" }
  button-primary-active: { backgroundColor: "{colors.brand-press}" }
  button-primary-disabled: { backgroundColor: "{colors.well}", textColor: "{colors.faint}" }
  button-outline: { textColor: "{colors.ink}", rounded: "{rounded.xl}", padding: "0.5rem 1rem", height: "3rem" }
  button-row-invoice: { backgroundColor: "{colors.ground}", textColor: "{colors.brand-text}", rounded: "{rounded.lg}", padding: "0 0.75rem", height: "2.75rem", width: "6rem" }
  button-row-review: { backgroundColor: "{colors.ground}", textColor: "{colors.waiting}", rounded: "{rounded.lg}", padding: "0 0.75rem", height: "2.75rem", width: "6rem" }
  stepper-button: { textColor: "{colors.ink}", rounded: "{rounded.lg}", size: "2.75rem" }
  quantity-entered: { textColor: "{colors.brand-text}", typography: "{typography.quantity}" }
  usual-pill: { backgroundColor: "{colors.tap}", textColor: "{colors.ink}", rounded: "{rounded.full}", padding: "0 0.5rem", height: "2rem" }
  option-chosen: { backgroundColor: "{colors.brand}", textColor: "{colors.on-brand}", rounded: "{rounded.xl}" }
  category-band: { backgroundColor: "{colors.brand-tint}", textColor: "{colors.ink}", typography: "{typography.label}", padding: "0.375rem 1rem" }
  segment-active: { backgroundColor: "{colors.ground}", textColor: "{colors.ink}", rounded: "{rounded.lg}", height: "2.75rem" }
  input-search: { backgroundColor: "{colors.ground}", textColor: "{colors.ink}", typography: "{typography.body}", rounded: "{rounded.xl}", height: "3rem" }
  flag-late: { backgroundColor: "{colors.problem-tint}", textColor: "{colors.problem}", typography: "{typography.label}", rounded: "{rounded.full}", padding: "0.125rem 0.5rem" }
  flag-cancel: { backgroundColor: "{colors.problem}", textColor: "{colors.ground}", typography: "{typography.label}", rounded: "{rounded.full}", padding: "0.125rem 0.5rem" }
  flag-needs-price: { backgroundColor: "{colors.waiting-tint}", textColor: "{colors.waiting}", typography: "{typography.label}", rounded: "{rounded.full}", padding: "0.125rem 0.5rem" }
  flag-neutral: { backgroundColor: "{colors.tap}", textColor: "{colors.ink}", typography: "{typography.label}", rounded: "{rounded.full}", padding: "0.125rem 0.5rem" }
---

# Design System: Distributor Order Portal

## Overview

**Creative North Star: "The Order Guide"**

The count sheet the kitchen already fills in, made live. A list of products in a fixed order, a printed column for the usual quantity, an empty column to fill in, and a total that is always in view. Filling in a line turns its number the business's colour, so a glance down the column shows what is done. The office reads the same paper from the other side: a list of orders, thin rules between rows, and beside each one the single thing to do next.

The ambition is precision and restraint. Premium means fast and obvious: large targets, readable prices, few steps, and layouts that work equally well in Spanish and English. Everything is neutral except the business's bar, its main action, what has been entered or chosen, and a small set of fixed state colours.

One system serves two surfaces. Ordering (`src/features/ordering/presentation`) is touch first, used one-handed in bright, wet kitchens. The office (`src/features/office/presentation`) is mobile first too, with a denser two-pane desk. Shared components are in `src/shared`; tokens are in `src/assets/main.css` and `src/shared/brand.ts`.

Four things are **not decided yet**: typeface, icons, depth and animation. This file records what the build uses today. Follow it for consistency, and do not treat it as permanent in those four.

**Key Characteristics:**
- A light ground with strong contrast, and dark and high contrast appearances.
- Each business's colours arrive as variables; Stellara's violet is only the fallback.
- Rows on thin rules under tinted bands, with numbers that line up in columns.
- The total and the next step stay pinned together.

## Colors

Neutral paper and ink, one business colour, and state colours that mean the same thing for every business.

### Primary
Six CSS variables carry a business's colours. They come from the database with the session, through `applyBrand` in `src/shared/brand.ts`, which accepts only six-digit hex codes and drops anything else. A variable that is not set uses its fallback.

| Business variable | Fallback | Becomes | Used for |
|---|---|---|---|
| `--business-primary` | Stellara violet (`brand`) | `--brand-primary` | Source of every brand derivation |
| `--business-on-primary` | `on-brand` | `--brand-contrast` | Text and icons on the brand colour |
| `--business-bar` | the primary | `--brand-bar`, light and high contrast | Top bar and phone status bar |
| `--business-on-bar` | the on-primary | `--brand-on-bar`, light and high contrast | Text and icons on the top bar |
| `--business-bar-dark` | fixed, see Appearances | `--brand-bar`, dark | Top bar in dark |
| `--business-on-bar-dark` | fixed, see Appearances | `--brand-on-bar`, dark | Text and icons on it |

What the stylesheet derives, mixed in OKLab:

| Role (utility colour) | Light | Dark | High contrast |
|---|---|---|---|
| Solid actions and chosen options (`brand`) | primary | primary | 62% primary, rest black |
| Brand-coloured text and numbers (`brand-text`) | primary | 55% primary, rest white | 62% primary, rest black |
| Bands, selected and open rows (`brand-tint`) | 9% primary on ground | 20% primary on ground | 14% primary on white |
| Pressed action (`brand-press`) | 82% `brand`, rest black | same | same |
| Pressed bar control (`bar-press`) | 86% bar, rest black | same | same |
| Line under the bar (`bar-edge`) | 90% bar, rest ink | same | same |

- **Bar and action are separate.** A business may have a pale bar and strong buttons.
- **Set the pairs together.** A primary without its on-primary gets white text; a bar without its on-bar gets the on-primary. Neither is checked for contrast.
- **Check a new brand in high contrast.** The 62% mix is meant to reach 7:1 on white. It does for the fallback violet, but a very light business colour can fall short.
- `brand` is for fills, `brand-text` for text. They differ in dark, so never set text in `brand`.

### Neutral
- **Ink** (`ink`): text and icons. **Muted** (`muted`): secondary text. **Faint** (`faint`): an untouched zero and text on a disabled button.
- **Line** (`line`): rules between rows. **Strong line** (`line-strong`): under column headings and above pinned bars.
- **Edge** (`edge`): the border of a pressable control. **Off** (`off`): the border and icon of a switched-off stepper.
- **Ground** (`ground`): the page, and the fill of neutral controls. **Well** (`well`): hover, pressed state, segmented control track, skeletons, disabled fill.
- **Tap** (`tap`): the fill of a small thing in a row (the usual pill, neutral flags, counts). One step past `well`, so it still shows on a hovered row.

### States
- **Waiting, amber** (`waiting`): needs a person before it can finish. No price, requests, Review, offline, a send being settled.
- **Problem, red** (`problem`): late, a cancel request, failures, removals.
- **OK, green** (`ok`): done or invoiced, in the chef's order status and success notices.
- **New, blue** (`new`): the chef's "Sent" status.
- **By office, teal** (`by-office`): a line the office changed or added.

Each state has a `-tint` for its ground. State text sits on its own tint or on ground. Solid amber or red with `ground` text is reserved for the action that carries that state ("Invoice without price", "Cancel order") and the Cancel flag.

### Appearances
Each person chooses Automatic (follows the phone), Light, Dark or High contrast. `src/shared/appearance.ts` sets `data-theme` on the root. Components use token utilities only and never branch on the theme.

Dark is for indoors and at night. High contrast is for bright sun and low vision: black text, no grey text, strong lines, darkened states on the light tints. The frontmatter holds the light values; these replace them:

| Token | Dark | High contrast |
|---|---|---|
| `ink` | #eef0f3 | #000000 |
| `muted` | #b3bac5 | #1a1d21 |
| `faint` | #9aa2ae | #1a1d21 |
| `line` | #2e333b | #5b626d |
| `line-strong` | #9aa2ae | #000000 |
| `edge` | #737b88 | #5b626d |
| `off` | #2e333b | #c3c9d1 |
| `ground` | #121417 | #ffffff |
| `well` | #1d2126 | #e9ecef |
| `tap` | #343b45 | #cbd1d9 |
| `waiting`, `waiting-tint` | #f6c46e, #33270f | #5c3200, light tint |
| `ok`, `ok-tint` | #7fdc9d, #11301e | #0b4424, light tint |
| `problem`, `problem-tint` | #ff9b91, #3a1613 | #8a130b, light tint |
| `new`, `new-tint` | #8ec5ff, #10294a | #073570, light tint |
| `by-office`, `by-office-tint` | #7fdbe0, #0d3134 | #0a4146, light tint |
| Bar fallback, on-bar fallback | #12172a, #eef0f3 | as light |

`src/app/__tests__/stylesheet.spec.ts` holds the contrast of `edge`, `tap` and every state on its tint, in all three appearances. Run it after changing any of them.

### Named Rules
**The Business Variable Rule.** No screen names a brand hex. Use `brand`, `brand-text`, `brand-tint`, `bar` and their partners, so the next distributor needs no code change.

**The Filled-In Rule.** A quantity in the business's colour is in this order. The usual quantity is grey text or a grey pill, never the business's colour.

**The Four Flags Rule.** On the office's order flags, only Late, Cancel, No price and Request have colour. Status (New, Invoiced, Delivered, Canceled) is plain grey text; Note and Changes are neutral. New is not said in lists.

**The Never Colour Alone Rule.** Every flag has a word and an icon. A day that already has an order has a dot and is announced; a chosen option is also announced (`aria-pressed`, `aria-checked` or `aria-current`).

**The Edge Rule.** A live control's border reaches 3:1 against `ground` and `well` in every appearance. Rules between rows stay lighter.

## Typography

**Font:** the system sans (`--font-sans`), one family for everything. This is current, not decided. Load no web font until the typeface is chosen.

**Character:** plain and legible at arm's length. Hierarchy comes from weight (400, 600, 700), size and ink, not from a second face.

### Hierarchy
- **Headline** (700, 1.5rem, 1.25): the total beside the main action (tabular), and the location on Review and on the open order. The last check before sending shows the location one step larger (1.875rem, in `brand-text`).
- **Title** (700, 1.125rem): office bar title, sheet titles, main button labels. The chef's desk path is 1.375rem.
- **Quantity** (700, 1.25rem, tabular): the number between minus and plus, and the pad's keys (600). From 1,000 up it is a fixed 17px, so it fits between the buttons at every text size.
- **Name** (600, 1rem, 1.375): product names. In office lists, an order still new is 700.
- **Price** (600, 0.9375rem, tabular): unit prices. It never breaks across lines.
- **Body** (400, 1rem) and **Meta** (400 or 600, 0.875rem): everything else. Units are 0.8125rem on phones.
- **Label** (700, 0.75rem): column headings and category bands, the printed parts of the sheet, are uppercase with 0.025em tracking. Office and line flags use the same size in plain case, untracked. The chef's order status is 0.875rem (600).

### Text sizes
The person chooses Standard, Large (root 112.5%) or Largest (root 125%), set as `data-text-size`. Sizes, row heights and the desk breakpoints are in rem, so they follow. Inputs are never below 16px, or iOS zooms.

### Named Rules
**The Lined-Up Numbers Rule.** Prices, quantities, totals and times use tabular figures (the `tabular` utility). In a column, amounts are right-aligned.

**The Whole Name Rule.** A product name wraps and is never cut off, at any text size, in either language. In the office's desk table only, a location may end after two lines and the client and sender after one, with the full text in the open order and on hover.

**The Plain Lead-In Rule.** A short phrase above a large name ("Delivery to", "Send this order for") is plain muted text, not small capitals.

## Layout

Lists, not dashboards. A phone has a brand bar, the content, and one bar pinned under the thumb. Anything wider spends its room on columns, not on stretching rows.

- **Gutters:** 1rem on phones; 1.5rem for desk panes. Product rows have 0.25rem of vertical padding on phones and 0.5rem from 640px, on a 2.75rem minimum.
- **Ordering:** at most 72rem wide. On a desk, the list and a 22rem summary panel with a 2rem gap; the panel replaces the bottom bar and sticks.
- **Office desk:** up to 112.5rem wide. Order table beside the open order, which takes 22 to 30rem (36vw between). The panes scroll by themselves and the page does not.
- **Office phone:** one order at a time with a progress bar, "All orders" one tap away, the action bar pinned at the bottom.

### Breakpoints

| Name | Width | What changes |
|---|---|---|
| tablet | 640px (screen) | Price gets its column; sheets become centred dialogs; photos may show |
| tablet wide | 768px (screen) | Unit gets its column, at standard text only |
| `desk` | 62.5rem (app) | Two panes, order table, summary panel |
| `wide` | 80rem (app) | Table gains Placed and Qty |
| `wider` | 90rem (app) | Table gains Delivered, where statuses mix |
| `widest` | 110rem (app) | The table's flags share a line |

App widths are container queries on `#app`, measured in the chosen text size, so larger text reaches the desk later. `src/shared/useDesk.ts` measures the same `desk` width in code; keep the two in step. Narrow cases, such as the total above a full-width button under 22rem, are container queries too.

### The order list's columns
Phone: Product, Usual (3rem), Qty (9rem), with unit and price under the name. From 640px: Product, Price (5.5rem), Usual, Qty. From 768px: Product, Unit (9rem), Price, Usual (3.5rem), Qty. Header and rows share one grid, so they always line up.

On a phone with larger text, plus and minus stay a fixed 48px while the number between them grows. At Large the usual quantity moves under the price ("Usual: 3"). At Largest the name takes its own line and price, usual and quantity share the next.

### Named Rules
**The Pinned Total Rule.** The total sits beside its main action and neither moves as the order changes. A total that leaves something out says "so far" in the office and counts it in the ordering bar.

**The 44 Point Rule.** Anything pressable is at least 2.75rem in both directions, on every width. Main buttons are 3.25rem; keys and secondary buttons 2.75rem or 3rem. A smaller drawing, such as the usual pill, sits inside a full-size target.

**The Rem Rule.** Size in rem, so text size carries everything. The exceptions are the larger-text controls above, which are fixed on purpose.

## Elevation & Depth

Depth is not decided yet. Today the system is flat: rules, strong lines and tints separate things, and pinned parts have a line at their edge and a solid ground. Rows, panels and buttons have no shadow.

### Shadow Vocabulary
- **Chosen segment** (`0 1px 3px rgb(0 0 0 / 0.12)`): the raised half of a switch or view filter.
- **Floating notice** (`0 6px 24px -6px rgb(0 0 0 / 0.35)`): the office's notice with Undo, on inverted ink.
- **Sheet backdrop** (`rgb(0 0 0 / 0.55)`): behind every sheet and dialog.

### Motion
Animation is not decided yet and is last and small. Today: a press scales to 0.97 and changes ground over 120ms (`cubic-bezier(0.23, 1, 0.32, 1)`, the `pressable` utility), skeletons pulse, and the number pad's saving key has a spinner. Nothing makes a person wait. Reduced motion stops all of it, and a still icon replaces the spinner.

## Shapes

Softly squared controls on straight rules.

- **0.5rem (`lg`):** controls inside a row or bar: steppers, keys, row buttons, icon buttons, notices.
- **0.75rem (`xl`):** things that stand alone: main buttons, fields, option tiles, the switch track, the summary panel.
- **1rem (`2xl`):** sheets (top corners only) and dialogs.
- **Full:** flags, counts, category shortcuts, the usual pill, the progress bar. The two smallest radii are for skeletons and text-sized targets.

Rows and bands are square and run edge to edge on a phone. A selected row has `brand-tint` and a thin continuous `brand-text` outline; keyboard movement in the office table thickens it to 2px. Dotted underlines mean "this word or number can be pressed" (usual quantity, sortable headings, the sender's name).

Icons are one set in `src/shared/AppIcon.vue`: a 24-point grid, 2-point round strokes, the current text colour, decorative by default. The set is current, not decided. Add to it rather than mixing in another.

## Components

Ordering, the number pad and the office screens are hand-built on Tailwind. All strings come from the translation files.

### Buttons
Solid, quiet and large; the label says exactly what happens.
- **Primary:** `brand` fill, `on-brand` text, bold 1.125rem, 3.25rem high, 0.75rem radius. It may carry a second, smaller line (Send names the location). Pressed `brand-press`; disabled `well` with `faint` text.
- **Outline:** 1px border, ink text, 600. The border is `edge` on options, keys and controls in a row, and `line-strong` on stand-alone secondary buttons. Inside a row it is 2.75rem with 0.5rem radius.
- **Brand outline:** `brand` border, `brand-text`: 2px for the strongest action on a past order, 1px in the office's rows.
- **Attention:** amber fill for "Invoice without price", amber outline for Review and "Set price". Red fill or outline for cancelling and removing.
- **Stepping back:** when something must be dealt with first, the usual main action becomes an outline. A late order's Invoice is outlined and Change day is solid.
- **Focus:** 3px `brand-text` outline, 2px offset. **Hover** adds a tint or an underline; nothing depends on it.

### Quantity and number pad (signature)
Minus, number and plus in a 9rem group with `edge` borders. Off controls go pale (`off`). Tapping the number opens the pad inside the row: the row tints, the number gets a 2px ring, the rest of the list keeps its place, and the last key is the solid Done. The office's line editor uses the same pad, and prices fill from the right.

### Usual quantity (signature)
One tap copies the usual into the order. On a phone: a 2rem `tap` pill with ink text and a dotted underline. From 640px: muted underlined text. Once the quantity is already the usual it rests as plain grey, without pill or underline.

### Order bar and summary panel (signature)
Count, total and next step, above a strong line at the bottom of phones and tablets; on a desk, a panel with a strong 1px border listing the lines. What became of a send shows directly above it.

### Order list rows
Product rows as above, under uppercase `brand-tint` category bands and a column header that sticks. Photos are optional, 3rem squares, from 640px only; phones show none, and a missing one leaves an empty tile.

### Order table (office desk)
Rows on thin rules, two lines each: location over client and sender, date over time, total over "so far". The last column holds only actions: Invoice (brand outline) or Review (amber outline), one shared width of at least 6rem, pinned to the right edge. The pinning is a trial. Headings with a dotted underline sort.

### Flags
Pills with a 14px icon and a word or two, the same in table, list and open order (`OrderFlags.vue`). Late: red on its tint. Cancel: solid red. No price and Request: amber. Note and Changes: `tap`. A line the office touched has its own flag (`LineChangeFlag.vue`): teal if changed or added, red if removed. Lines without a price keep an amber ground.

### Options and switches
- **Chosen day, time or setting:** solid `brand`, against `edge` outlines. Decided; keep it solid.
- **Segmented control** (the chef's two lists, the office's four views): a `well` track with the chosen part raised to ground. Counts sit in `tap` pills; a late count is red.
- **Category shortcuts:** `edge` outline pills that scroll sideways and jump to the category.

### Inputs / Fields
Search: 3rem high, 0.75rem radius, `line-strong` border, leading icon, its own clear button, a 3px `brand-text` ring on focus. Hint text is `muted`. Errors are a red 600 line beside the action; a wrong field takes a `problem` border.

### Sheets and dialogs
Native dialogs: rising from the bottom on a phone, centred (28rem at most) from 640px. Title, close button, a line, then content. Closing works by Escape, by the button and, on choice sheets, by tapping outside. Short questions are centred at 24rem. Where the answer would undo, discard or cancel, the safe answer comes first.

### Navigation
The brand bar is one row and carries no logo, on any screen or width. Ordering: back when there is one, the location, cart when relevant, settings, orders; the title shows only on a desk, as a path. Office: back, the title, settings. The phone's status bar takes the bar's colour.

### Notices
Full-width tinted strips (amber offline, red not saved) or tinted blocks with an icon, at the place they concern. After invoicing, an inverted notice (ink ground) offers Undo.

## Do's and Don'ts

### Do:
- **Do** use the token utilities (`bg-brand`, `text-brand-text`, `border-edge`, `bg-tap`), so every business, appearance and text size works at once.
- **Do** check each screen at 320px and at phone, tablet and desk widths, in Spanish, at Largest, and in all three appearances.
- **Do** show the price before anything is sent: ink at 600, with the unit in muted text.
- **Do** put colour where something needs a person, and leave the rest of the office's list in grey.
- **Do** use Spanish's fewest clear words, and size shared controls for the longer language.

### Don't:
- **Don't** write a business's colours, logo or name into code, styles or this file. They come from the database.
- **Don't** colour the usual quantity, or the office's status, Note and Changes.
- **Don't** put a logo in a top bar.
- **Don't** turn order or product lists into a grid of cards or a status board.
- **Don't** use `line` for a control's border.
- **Don't** rely on hover, or add motion that delays an action.
- **Don't** treat the typeface, icons, depth or animation here as decided.
