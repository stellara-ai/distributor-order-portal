# Designing a look in Figma

A **look** is a complete style for the app: its colors, corner sizes, font, shadows, frosted panels and page background. The app has one today, `base`. Each new look is designed in Figma as variables, exported, and added to the app with no change to any screen. A business's own brand (its colors, greys, corners and font, set on the Brand screen) sits on top of whichever look it uses.

The app calls this a "look" because "theme" already names light, dark and high contrast, which every look has.

## 1. Set up the collection

1. In Figma, create one variable collection for the look, named after it: `Space`, `Market`, `Classic`. Use lower-case letters and dashes for the folder name later (`space`).
2. Give the collection three modes, spelled exactly: **light**, **dark**, **contrast**.
3. Name every variable `group/name`, using the names in the tables below. The group becomes a folder in the variables panel. Names are lower case with dashes, exactly as listed: `color/ink`, `color/line-strong`, `radius/lg`.
4. Put real values in this collection, not references to another collection (see "Limits" below).

## 2. The names a look must give

The app reads exactly these names. A look must give every one of them in **light**. **dark** and **contrast** may repeat them all (Figma exports every mode in full, which is fine) or only those that differ.

### Colors (`color/…`, color variables)

| Name | Its job |
|---|---|
| `ground` | The page itself. |
| `chosen` | A card, and a chosen row's fill. |
| `well` | A sunken area: a search field, a quiet button. |
| `line` | A line between rows. |
| `line-strong` | A stronger line. |
| `card-line` | A card's edge. |
| `edge` | A field's border. Must show against `ground` and `well` at 3 to 1. |
| `ink` | Main text. |
| `muted` | Quieter text. Must read on `ground` at 4.5 to 1. |
| `faint` | The quietest text. |
| `off` | Something switched off or not available. |
| `tap` | A small control in a row (its fill). Must stand apart from `ground` and `well`, with `ink` readable on it at 7 to 1. |
| `track`, `thumb` | A segmented choice or a switch: the track, and the part that slides. |
| `key`, `key-edge` | A plus or minus button, and its outline (outline only shows in high contrast; give it a fully transparent color in light and dark). |
| `pill` | The usual quantity on a phone. |
| `brand` | The main color before a business sets its own. |
| `waiting`, `waiting-tint` | A state: waiting (text or icon, and its pale background). |
| `ok`, `ok-tint` | A state: done, all right. |
| `problem`, `problem-tint`, `on-problem` | A state: a problem, its background, and text on a solid problem color. |
| `new`, `new-tint` | A state: new. |
| `by-office`, `by-office-tint` | A state: changed by the office. |
| `paper`, `paper-line`, `paper-muted` | The invoice as paper, which stays white in every look. |
| `scrim` | The dimming behind a sheet (a see-through black). |
| `knob` | A switch's knob. |
| `on-person` | Text on a person's initials circle. |
| `sample-dark`, `sample-dark-line`, `sample-dark-text` | The dark sample on the Brand screen. |
| `google-credit` | The "powered by Google" credit on an address search. |

The state colors must stay recognizable in every look: red for a problem, amber for waiting. Each state's text must read on its own tint at 4.5 to 1 (7 to 1 in high contrast).

### Corners (`radius/…`, number variables, in pixels)

| Name | Used for |
|---|---|
| `sm` | Small chips and tags. |
| `md` | Fields. |
| `lg` | Buttons and most cards. |
| `xl` | Large cards and sheets. |

A business's Corners setting (Square, Round) replaces these; Rounded keeps the look's.

### Font (`font/sans`, a string variable)

The font family, with fallbacks, separated by commas: `Inter, -apple-system, sans-serif`. Only a font the app carries can be used (today Inter, Nunito Sans, Figtree, Poppins, Source Serif 4, or the phone's own); ask for another to be added first. A business's Font setting replaces it.

### Frosted panels (`blur/…` number variables in pixels, `opacity/…` number variables from 0 to 1)

| Name | The panel |
|---|---|
| `panel` | The bar along the bottom that holds the main action. |
| `toolbar` | The five-button toolbar at the bottom of a phone. |
| `header` | An order's header on the office's desk. |
| `sheet` | Sheets and side drawers. |

`opacity` is how much of the panel's own color shows (1 is solid); `blur` is how much what lies under it is blurred (0 is none). Each panel's opacity must be at least 0.6, so text on it never rests on what scrolls under it. The top bar never frosts: iPhone blurs the top of the app already. High contrast, and a phone set to reduce transparency, always show solid panels.

### Shadows and page background

Figma variables cannot hold a shadow or a gradient, so these two are written by hand (send the values; they are added to the look's files) or exported with a plugin that writes them in the same format (Tokens Studio, Token Exporter).

| Name | What it is |
|---|---|
| `shadow/chosen` | Under a chosen row. |
| `shadow/raised` | Under a button that sits up off the page. |
| `shadow/bar` | Above the bottom bar. |
| `shadow/cap` | Cast left by the end of a row that scrolls under it. |
| `shadow/card` | Under a card. |
| `shadow/float` | Under what floats over the page: sheets, menus. |
| `shadow/push` | Cast by a screen sliding in. |
| `background/page` | Behind the page: a gradient from top to bottom, an image that tiles (its file goes in `public/looks/<look>/`), or `none`. |

A shadow may be several, and a glow is a shadow with no offset (`0 0 24px`, in a see-through color). High contrast never shows shadows or a page image.

## 3. Export and add it

1. In Figma, export the collection's variables as JSON (the W3C design-token format, DTCG). Figma writes one file per mode.
2. Rename the files `light.tokens.json`, `dark.tokens.json` and `contrast.tokens.json`.
3. They go in `src/shared/looks/<look>/`, for example `src/shared/looks/space/`. Images for the page background go in `public/looks/space/`.
4. The build checks the look. It stops, naming the variable, when a name is unknown, misspelled or missing, or a value cannot be used. The tests then check that text reads and controls show in light, dark and high contrast, and that frosted panels keep text readable. A look that fails is fixed in Figma and exported again.

## Limits today

- **References.** A variable that points at another (`color/ground` set to `{palette/stone/50}`) is exported as a reference, which the app does not follow yet. Either give the look's collection real values, or ask for references to be followed (the palette collection is then exported alongside).
- **Choosing a look.** Looks are built into the app, but no setting chooses one yet: every business uses `base`. Choosing a look per business, on the Brand screen, is the next step once there are looks to choose from.
- **Spacing, type sizes and motion** are not part of a look yet. Each can be added the same way when a look needs it.
