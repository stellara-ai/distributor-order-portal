# Loading, feedback and touch layout: plan

Approved by the owner on 2026-11-27, with defaults except where noted. Resume from **Progress** at the bottom.

## Rules

- **Loader by wait and layout.** Nothing under about 250 ms. A known layout loading for the first time gets a skeleton; a short action gets a spinner in its button; multi-step or AI work gets staged status text; a known percentage gets a progress bar. Loaders appear after 250 ms and, once shown, stay at least 400 ms. The 400 ms minimum never applies to the quiet "Updating" cue.
- **Five states for every data area:** loading, loaded, empty (with the next action), error (with Try again), refreshing (data stays, small "Updating" cue). A failed refresh never replaces data on screen: the data stays with a "Couldn't refresh" strip.
- **Buttons, by kind, not by screen width.** Icon-only: spinner alone. With words: words stay, spinner added ("Sending…"). Disabled while busy, `aria-busy`, width locked (CSS: both labels in one cell), a short ✓ where the screen stays, the label back and an inline error on failure.
- **Errors inline**, next to what failed. Notices only for Undo, Saved and Sent.
- **Placement.** Frequent and main actions at the bottom, information and rare actions at the top, destructive away from common. Confirms are bottom sheets on a phone, the safe choice nearest the thumb. One sticky bottom action bar, aware of the safe area and the keyboard, with a reserved slot for the command (microphone) button. Targets at least 44 px with space between.
- **Offline.** Only actions that are safe to repeat, with an ID made on the device, are captured and sent later: the driver's Loaded ticks and signatures (owner, 2026-11-27). The chef's draft order is already on the device. Send order, Confirm and Invoice stay blocked with a clear message; an invoice waits for signal.
- **No chef tab bar** (owner: keep the room). **Vibration on Android only.** "New order came in" belongs to the notifications work.

## Shared pieces (`src/shared`, flat: FA-EX-004)

| Piece | Job |
|---|---|
| `useShownAfter(busy, { delay, atLeast })` | The no-flicker timing every loader uses |
| `AsyncRegion.vue` | The five states for a data area, from its queries; slots for the data, empty and error |
| `SkeletonShapes.vue` | Rows, a line or a block |
| `LoadingSpinner.vue` | One spinner; still under reduced motion |
| `AsyncButton.vue` | `busy`, `label`, `busyLabel`, `variant`, `iconOnly`, `done` |
| `ConfirmSheet.vue` | Confirms as a bottom sheet, on `SheetDialog` |
| `useNotices()` + `NoticeHost.vue` | Undo, Saved, Sent; above whatever bar is at the bottom |
| `BottomActionBar.vue` | The one sticky bar, with the command slot |
| `toProblem(error)` | One error shape: offline, refused, stale, failed |
| `haptic(kind)` | Android vibration |
| `StagedStatus.vue` | Spec only until the AI command bar: heard, steps, result |

Words shared by every screen live under `common` in the locale files.

## Phases

| Phase | Work | When |
|---|---|---|
| 0 | `common` words; "Loading orders…" off the screens that are not order lists | Done 2026-11-27 |
| 1 | `useShownAfter`, `SkeletonShapes`, `LoadingSpinner`, `AsyncRegion`, `RegionNotice`, `toProblem`; data kept on a failed refresh; office lists, Settings and its panes, the chef's lists; axe as a dev-only check | Done 2026-11-27 |
| 2 | `AsyncButton` on every async button | Done 2026-11-27 |
| — | Then: the "UI states & mobile standards" section for the frontend-architecture skill in stellara-skills, diff shown to the owner before committing. It carries the loader standards and decisions above and the motion taken from Emil Kowalski's work (Vaul's sheets and drawers: 0.5 s, `cubic-bezier(0.32, 0.72, 0, 1)`, drag to dismiss at 25 % or 0.4 px/ms, the screen behind scaled back; press feedback; notices; list settling), as part of the UI architecture (owner, 2026-11-27). Motion follows Emil Kowalski's skills (`emilkowalski/skills`: `animate`, `gestures`, `emil-design-eng`, `choreograph`, `review-animations`), named there as the standard for any animation; Phase 3's sheets are built with them | After 2 |
| 3 | `ConfirmSheet`, `NoticeHost`, `BottomActionBar` (command slot); Invoice all and Sign sticky; sheets and drawers move like Vaul (0.5 s, `cubic-bezier(0.32, 0.72, 0, 1)`, drag to dismiss at 25 % or 0.4 px/ms, the screen behind scales back) through `vaul-vue`, version pinned, used only inside `SheetDialog` so it can be swapped | By 2026-12-06, else after launch |
| 4 | Driver error messages, vibration, offline capture of Loaded ticks and signatures | After notifications |
| 5 | `StagedStatus` with the AI command bar | With voice |

**Checks per phase:** lint, type check, tests; Playwright at 390 and 1280 px with a slow network and offline; English and Spanish; two brands in light, dark and high contrast; axe; real iPhone Safari, iPhone Chrome and Android Chrome for phase 3.

## Progress

- 2026-11-27: Phase 0 done and merged. Owner approved `vaul-vue` (with `reka-ui` and `@vueuse/core`) for Phase 3, and Phase 1 started.
- 2026-11-27: Phase 1 done on branch `feedback-phase-1`. The chef's screens keep `ListStatus` (now on the shared skeleton and delay) for nothing-to-show, with `RegionNotice` over kept data, since the catalog moves its list into the search drawer; the office's screens and Settings use `AsyncRegion`.
- 2026-11-27: Phase 2 done on branch `feedback-phase-2`: `AsyncButton` (off at once, busy words and spinner after 250 ms, every label in one cell so the width never changes, `aria-busy`, optional ✓ done) on the office's Confirm, Confirm all, Cancel, Undo, Try again, Change day, Save delivery times, Remove line, image upload, and the people and printer forms; the chef's Send order (bar and panel), Ask to cancel and Take back; the driver's Invoice, Invoice all, Mark all loaded and Load all; signing's Save; sign-in's two buttons. `AsyncButton` takes its look from the classes given rather than a `variant` prop, so no button changed its look. The print dialog keeps its per-printer status line.
- 2026-11-27: Phase 3 under way on branch `feedback-phase-3`. Done: `SheetDialog` on `vaul-vue` 0.4.1 (with `reka-ui` 2.12.0; `@vueuse/core` comes with them), phone only, desks keep the centered dialog; `header` slot; sheets above side drawers (`z-[60]` over `z-50`); a sheet opens a frame later so a hand-over keeps the screen scaled back. The office's line editor is a sheet. `ConfirmSheet` (safe choice last, nearest the thumb, focused) replaces the centered Undo, Cancel, Clear order, Replace order, Ask to cancel and Discard changes confirms. `SideDrawer` (Vaul, from the right) holds the chef's order and past-order drawers. Then: the location, sender contact and settings sheets on `SheetDialog`; the profile menu's phone drawer on `SideDrawer` (contents in `ProfileMenuBody`); `BottomActionBar` (notice slot, reserved `command` slot) for the chef's bar, the office's bar, Invoice all and signing's Save; `NoticeHost` (one floating place above whatever bar is at the bottom, measured by `useBottomChrome`) for the update, Loaded and the office's floating notices. Notices tied to an action stay in the bar's notice slot. Left: real-phone checks.
- 2026-11-27: Motion pass from `/find-animation-opportunities` (Emil Kowalski's), all five built: notices enter and leave through a `ui-notice` transition (catchable, leave the way they came); the office queue's next order slides in 12px over 160 ms; the chef's delivery section opens to its height; the desk's profile dropdown grows from the button (150 ms); the sent check settles in once. Clean-ups, each checked with a search first: the old drawer and phone-sheet keyframes for native dialogs (`ui-order-drawer`, `ui-drawer-in`, `ui-sheet-in`) removed, since no native dialog opens on a phone now; the setup bar grows by `scaleX` instead of width. Rejected, to stay still: quantity taps, keyboard moves in the desk inbox, skeleton-to-data fades, hold-to-confirm, totals counting up. Also fixed: on a desk, choosing an order in Your orders scrolled the page to the top (a query-only change now keeps the scroll) and opened the new order where the last was scrolled to (keyed by order).

## Running axe

`axe-core` is a dev dependency. The page's security policy blocks injected scripts, so load it from the dev server's own address: with `npm run dev` running, in the browser add `<script src="/node_modules/axe-core/axe.min.js">` (Playwright: `page.addScriptTag({ url: 'http://localhost:5173/node_modules/axe-core/axe.min.js' })`), then `await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })`. 2026-11-27: no violations on the office list (phone), Settings → Users (desk) and the chef's usual list (phone).

