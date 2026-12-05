# Prompt for Figma's AI

Select the duplicated collections, then paste everything below the line.

---

You are the art director for a white-label app. Invent three looks for it that are genuinely different from each other and from the `Base` collection. Be bold and original: each look should have its own mood, color story, corner character and type personality, and a short name and one-line idea that explain it. Surprise me. Then build each look by changing the values in one copy of the `Base` variable collection.

**The app.** Wholesale food distributors use it to take orders from restaurants and hospital kitchens, invoice them, and deliver. Kitchen staff order on phones, often in a hurry, in steam or bright sun. The office works on phones and computers. Drivers use it at the door. Every screen is in English and Spanish, and Spanish runs about a third longer. It must feel premium, fast and obvious: large tap targets, readable prices, few steps.

**Every look is a base for a business's own brand.** Each distributor sets its own main color, second color, logo and font on top of the look, so a look sets the mood and must still work under any brand color. `color/brand` is only the color shown before a business sets its own.

## What you may change

- Values only, in a copy of `Base`, one copy per look. Name each copy after its look.
- Any color value, within the rules below.
- `radius/sm`, `radius/md`, `radius/lg`, `radius/xl`: any sizes in px, keeping sm < md < lg < xl.
- `font/sans`: exactly one of `Inter`, `Nunito Sans`, `Figtree`, `Poppins`, `Source Serif 4`, or `system-ui` for the phone's own font.
- `blur/panel`, `blur/toolbar`, `blur/header`, `blur/sheet`: 0 to 30 px. These frost the panels that float over content: the bottom action bar, the bottom toolbar, an order's header, sheets.
- `opacity/panel`, `opacity/toolbar`, `opacity/header`, `opacity/sheet`: 0.6 to 1, where 1 is solid.

## What you may not change

- Do not rename, add, delete or regroup any variable. Every name stays exactly as it is.
- Keep exactly three modes, named `light`, `dark` and `contrast`, each with a value for every variable.
- Use plain values, never references to other variables or collections.
- Leave `color/paper`, `color/paper-line` and `color/paper-muted` as they are: the printed invoice stays white. Leave `color/google-credit` and `color/knob` as they are.

## Rules each look must pass, in light and dark (the app's build checks them)

- Readable text: `color/muted` on `color/ground` at least 4.5:1; `color/ink` on `color/tap` at least 7:1; `color/ink` on `color/key` at least 7:1.
- Visible controls: `color/edge` on `color/ground` and on `color/well` at least 3:1; `color/tap` against `color/ground` at least 1.2:1 and against `color/well` at least 1.15:1; `color/key` against `color/ground` at least 1.12:1.
- States keep their meaning: `problem` is red, `waiting` is amber, `ok` is green, in every look and mode. Each state color on its own `-tint` at least 4.5:1.
- Frosted panels keep text readable: `color/ink` must stay readable on each panel's color even with dark content scrolling under it.
- Greys stay quiet, so a business's brand color carries the accent.

## The contrast mode

It is for bright sun and low vision: near-black text on white or near-white, strong dark lines, no tints, no transparency (every opacity 1, every blur 0). It may echo the look's character (corner sizes, font), but it stays plain. State colors on their tints at least 7:1, and `color/key-edge` on `color/ground` and on `color/well` at least 3:1.

## Also give, for each look, in words or values

Figma variables cannot hold these, so describe them next to the look:

- its shadows: under cards, under a raised button, under what floats over the page (a sheet, a menu), and any glow;
- what lies behind the page: a plain color, a gradient (top to bottom, with its colors), or a tiling texture.

## Then show it

For each look, in light, dark and contrast, make one phone-sized frame (390 × 844) built only from the look's variables: a list of products with names, unit and price, quantities and + / − buttons; a two-part tab control with one tab chosen; a main button in `color/brand`; a red "problem" badge and an amber "waiting" badge; a bottom toolbar with five icons. Use Spanish product names, such as "Corazones de lechuga romana".

Finally, list any rule above that a look does not meet, and why.
