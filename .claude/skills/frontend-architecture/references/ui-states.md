# UI states, feedback and sheets: the building blocks

The pieces rules 8 and 9 expect in `shared/` (`shared/ui` for components, `shared/lib` for helpers and composables or hooks). Names are the expected ones; a project may name them otherwise and say so. Each is built once and used by every screen.

## Choosing a loader

| The wait | Shown |
|---|---|
| Under about 250 ms | Nothing |
| First load of a known layout (a list, a card, a form) | Grey shapes of what is coming (a skeleton) |
| A short action | A spinner inside the button pressed |
| Several steps, or AI work | Staged status text: what was understood, each step, the result |
| A known percentage | A progress bar |
| A low-risk change (a quantity, a tick) | None: shown at once, rolled back with an inline message if the server refuses |

A loader appears only after 250 ms and, once shown, stays at least 400 ms. The page's frame (bars, title, tabs) draws at once; only the data areas wait. Refreshing shows a quiet "Updating" only when it takes over a second, so background refreshes never flash it.

## Buttons that wait

Chosen by the kind of button, never by screen width:
- Pressed, it is off at once, so nothing is sent twice, and marked busy for screen readers.
- A button with words keeps them and gains a spinner ("Sending…"); an icon-only button shows the spinner alone and keeps its name for screen readers.
- Its size never changes: every label it can show shares one cell, so the widest sets the width.
- Where the screen stays, a short check confirms it ("Saved"). On failure the label comes back with an inline message beside the button.

## Errors and notices

Errors are said where they happened, beside the field, the button or the area, and stay until dealt with. Notices that come and go are only for Undo, Saved and Sent; a notice tied to an action sits in the bottom bar just above its buttons, any other floats in the one notice place above that bar. Every failed action is mapped once, in `data/` or one shared helper, to one shape: no answer, refused with its reason, changed meanwhile, anything else.

## Placement detail

- The bottom action bar respects the safe area and reports its height so notices float above it.
- A tab bar holds five places at most, and only when the app has several places to switch between; a single frequent action needs the action bar, not a tab bar.
- Targets 44 by 44 points (48 dp on Android) with space between; text 16 px or larger where it is typed into.
- On a desk, a sheet may open as a centered dialog and a menu as a dropdown from its button.

## The pieces

| Piece | Kind | Job and interface |
|---|---|---|
| `useShownAfter(busy, { delay = 250, atLeast = 400 })` | composable / hook | Whether a loader shows: only after `delay`, then for at least `atLeast`. Every loader uses it |
| `regionOf(queries)` / `useRegion(...queries)` | pure function + composable / hook | The state of an area fed by queries: `loading`, `error` (only while there is nothing to show), `stale` (a refresh failed, data kept), `loaded`, plus `refreshing`. `useRegion` also gives Try again, which fetches again only the queries that failed. With TanStack Query: `isPending`, `isLoadingError`, `isRefetchError`, `isFetching` |
| `AsyncRegion` | component | The five states for one area. Props: the region, the skeleton's shape. Slot: the screen's own empty and loaded content. Emits `retry`. Shows the skeleton after 250 ms, the error with Try again, a "could not refresh" strip over kept data, and "Updating" only after a second |
| `RegionNotice` | component | The "could not refresh" strip alone, for screens whose layout cannot sit inside `AsyncRegion` (a list moved into a search drawer) |
| `SkeletonShapes` | component | Grey shapes in the coming layout: rows, cards, a detail, form rows. Hidden from screen readers; the area says "Loading". Still under reduced motion |
| `LoadingSpinner` | component | One spinner in the text's color; still under reduced motion; hidden from screen readers |
| `AsyncButton` | component | Props: `busy`, `label` (or a slot), `busyLabel`, `iconOnly`, `done`, `doneLabel`, `disabled`, `type`. Off at once while busy, `aria-busy`, spinner and busy words after 250 ms, every label stacked in one grid cell so the width is fixed, a check when done. Takes its look from the classes given, so adopting it changes no button's look |
| `toProblem(error)` | pure function | One shape for a failed action: `offline` (no answer), `refused` (with the server's reason), `stale` (changed meanwhile), `failed`. One message per shape, per language |
| Shared words | locale files | `common.loading`, `retry`, `loadFailed`, `updating`, `couldNotRefresh`, `saved`, `saving`: no screen borrows another screen's words |
| `ConfirmSheet` | component | A confirm as a bottom sheet on a phone: the safe choice nearest the thumb, the destructive one above; a centered dialog on a desk |
| `useNotices()` + `NoticeHost` | composable / hook + component | One queue of notices for Undo, Saved and Sent only, placed above whatever bar is at the bottom. Never errors |
| `BottomActionBar` | component | The one sticky action bar: safe area, rises with the keyboard (rule 6), a reserved slot for the command or microphone button |
| The sheet component (`SheetDialog` or similar) | component | Every sheet and drawer, with Vaul's motion inside (rule 9). A library behind it (for Vue, `vaul-vue`; for React, `vaul` or its successor), version pinned, used nowhere else, so it can be swapped |
| `StagedStatus` | component | For AI or multi-step work: what was heard or understood, each step as it runs, the result. Localized |
| `haptic(kind)` | helper | A short vibration on key confirmations where the platform allows it (Android); silent elsewhere |

## Motion values (from Vaul and Emil Kowalski's skills)

| What | Value |
|---|---|
| Sheet and drawer open, close, snap | 0.5 s, `cubic-bezier(0.32, 0.72, 0, 1)` |
| Drag to dismiss | closes past 25 % of the visible height, or on a release faster than 0.4 px/ms; else springs back |
| Screen behind an open sheet | scaled to `(width − 26) / width`, moved down 14 px plus the top safe area, 8 px corners, on black; follows the drag |
| Scrolling inside a sheet | no drag for 100 ms after a scroll |
| Screens (rule 7) | about 250 ms, transform and opacity only |
| Everything | off when the device asks for reduced motion |

For anything not listed, use the Emil Kowalski skills: `animate` to build a motion, `gestures` for drags and sheets, `choreograph` for several things moving together, `review-animations` and `emil-design-eng` to check it.

## Checks for a screen

- Each data area shown loading (with a slow network), loaded, empty, error, and refreshing after a failed refresh, in each language.
- Each async button pressed on a slow network: off at once, busy words after a quarter second, same size throughout, the error inline on failure.
- Offline: data still readable; what may wait is kept; what may not is blocked with its reason.
- Two brands, in light, dark and high contrast.
- An automatic accessibility check (axe, WCAG 2 A and AA) on each screen; where the page's security policy blocks injected scripts, load axe from the app's own address in development.
- Sheets on iPhone Safari, iPhone Chrome and Android Chrome: drag, flick, scroll inside, keyboard open.
