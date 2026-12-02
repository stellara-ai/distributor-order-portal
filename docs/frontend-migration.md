# Frontend migration

Bringing this app into its architecture rules (CLAUDE.md, "Frontend architecture") in small steps. Each step is one commit with the app building and its tests passing. This file is the record: read it before continuing, update it with every step.

Started: 2026-11-22 at commit `7381613` · Branch: `frontend-architecture-migration` · Part A merged into `main` on 2026-11-22 (merge commit `21d6cb7`)

Assessment this is built from: `stellara-skills/research/2026-11-22-distributor-order-portal-frontend-assessment.md` (made at commit `5a72f6a`).

## Starting state

| Check | Command | Result before any change |
|---|---|---|
| Build | `npm run build` | Fails on this computer: there is no `.env.production.local`, so the settings check stops it. With placeholder settings on the command line and the output sent outside the project it passes (312 modules). Every step is checked that way |
| Type check | `npm run type-check` | Pass |
| Tests | `npm test` | Pass: 21 files, 163 tests |
| Lint | `npm run lint` | Pass, no warnings (before the architecture rules were added) |

No test renders a `.vue` file. A move is proven by the type check, the build and lint only.

## Folder mapping (approved 2026-11-22 for Part A)

| Today | Becomes |
|---|---|
| `src/app` | `app` |
| `src/app/format.ts`, `i18n.ts`, `brand.ts`, `preferences.ts`, `SettingsDialog.vue`, and what only they need | `src/shared` (step 2) |
| `src/features/*/data`, `state` | The same |
| `src/features/*/model.ts` | `model/index.ts` (step 4a) |
| `src/features/*/presentation/*View.vue`, plus `DeskInbox.vue` and `PhoneQueue.vue`, and the wiring composables | `presentation/views` (step 4) |
| Everything else in `presentation/` | `presentation/components` (step 4) |
| `NumberPad.vue`, `keypad.ts`, `removalReason.ts` and the order types both features read | `src/shared` (step 3) |
| `supabase/functions/_shared/core` (`@core`) | Its own `core` layer, allowed from every layer (FA-EX-001) |
| `src/prototype`, `src/features/*/prototype` | No layer (FA-EX-003) |

Features: `office`, `ordering`.

Not yet placed (not part of Part A or Part B; see "Waiting on the owner"): `src/main.ts` and `src/App.vue` (belong in `src/app`).

## Baseline

Counts are lint warnings unless marked. "At start" is the first lint run with the rules on, before the exception and the config fix in step 1.

| Violation type | Count at start | Count now |
|---|---|---|
| Files outside a layer | 8 (6 in `src/prototype`, 2 entry files) | 2 (the 6 are covered by FA-EX-003) |
| Feature imports `app` | 37 | 0 |
| Cross-feature import (office imports ordering) | 7 | 0 (1 left in the office prototype's test, covered by FA-EX-003) |
| `data/` or `state/` importing `model.ts`, read by lint as an upward import | 4 | 0 |
| False positive: a test importing `node:fs` | 1 | 0 (config fixed) |
| Network call outside the data layer | 0 | 0 |
| Server data copied into a store | 0 (by review) | 0 |
| Size signal (file over 200 lines) | 3 | 3 |
| Component imports `data/` or a view's wiring (Part B, B1; shown once files are sorted) | not visible | 0 (14 after Part A: office 5, ordering 9) |
| **Total lint warnings** | **60** | **5** |

Not counted by lint (found by review, listed under Part B): 8 components that read a query, a store or the route, plus 3 through the send lock; 3 module-level stores (all settled by B1 and B2); 4 places where view state is not in the URL; 10 size signals by template length or props.

## Enforcement

- Lint warnings allowed (`--max-warnings`): **5** (60 on the first run, 51 after step 1, 14 after step 2, 9 after step 3, 5 after step 4a, 10 after step 4b, 19 after step 4c, 5 after B1)
- Import rules: warning
- Network rules: warning
- Size signals: warning

The rules live in `eslint.architecture.js`, spread into `eslint.config.ts`. This project's copy differs from the house config in two places, both marked in the file: a `core` layer every layer may import, and Node's own modules allowed (the house config flagged `node:fs` in a test).

Proven on 2026-11-22: a new file in `src/shared` importing a feature through the `@/` alias raised the count to 52 and failed `npm run lint`; with the `core` policy turned to "disallow", 46 `@core` imports were flagged, so the layer is recognised.

## Steps

Status is one of: to do, in progress, done, skipped.

### Part A (approved 2026-11-22): done, merged 2026-11-22

| # | Step | Kind | Status | Commit | Notes |
|---|---|---|---|---|---|
| 1 | Lint rules on as warnings, ratchet recorded, `core` layer added | change | done | `2317dbe` | Dev dependencies added with the owner's yes: `eslint-plugin-boundaries`, `eslint-import-resolver-typescript`. Ratchet 51 |
| 2 | Move the five `src/app` modules that features import (`format`, `i18n`, `brand`, `preferences`, `SettingsDialog.vue`) to `src/shared` | move | done | `321943e` | Untested move: proven by type check, build and lint. Moved with them, so `shared` does not import `app`: `appearance.ts` (only `preferences` and the settings dialog use it), the `locales/` folder (`i18n.ts` loads it; the translation lint now reads `src/shared/locales`), and the tests of `brand`, `i18n` and `appearance`. Ratchet 51 to 14 |
| 3 | Move `NumberPad.vue`, `keypad.ts`, `removalReason.ts` and the shared order types to `src/shared` | move | done | `9eea7a8` | Untested move, except `keypad.ts`, whose test moved with it. The types both features read (`LocalizedText`, `Location`, `PastOrderLine`, `OfficeRequest`, `OrderPerson`, `PastOrder`) are now in `src/shared/orderTypes.ts`, cut from `ordering/model.ts` unchanged; `ordering/model.ts` re-exports them, so ordering's own files keep their imports. Office's production code no longer imports ordering; the one import left is the office prototype's test, which uses the ordering prototype by decision (FA-EX-003). Ratchet 14 to 9 |
| 4a | Turn each feature's `model.ts` into a `model/` folder (`model/index.ts`) | move | done | `a0f2b50` | Added with the owner's yes on 2026-11-22, before the sort: lint reads a `model.ts` file as "the feature", so every view and component importing it would have been flagged (20 new warnings in a trial of step 4). No import path changed: `../model` resolves to the folder. Ratchet 9 to 5 |
| 4b | Sort office's `presentation/` into `views/` and `components/` | move | done | `13f03a0` | Untested move. Moves and import paths only. Views: the three route screens, `DeskInbox.vue` and `PhoneQueue.vue` (the two halves of the inbox), and `useOffice.ts` (wiring, with the views). Components: the rest, with the helpers they use (`inbox.ts` and its test, `review.ts`, `confirmNotice.ts`, `undoKey.ts`). Ratchet raised 5 to 10 with the owner's yes: the move shows 5 imports that were already there, all Part B item B1 (`ConfirmNotice.vue` to `data/` and `useOffice`, `LineEditor.vue` to `data/` twice, `OfficeLayout.vue` to `data/`) |
| 4c | Sort ordering's `presentation/` into `views/` and `components/` | move | done | `8a5fd5e` | Untested move. Moves and import paths only. Views: the five route screens, the wiring (`useOrder.ts`, `sendState.ts`) and the helpers only views use (`history.ts`, `search.ts`, with their tests). Components: the rest, with `rowGrid.ts`. Ratchet raised 10 to 19 with the owner's yes: the move shows 9 imports that were already there, all Part B item B1 (components importing `useOrder` or `sendState`: `HistoryRow`, `LocationSwitch`, `OrderBar`, `OrderLayout` twice, `OrderSummaryPanel`, `ProductRow`, `QuantityControl`, `TopBar`) |

### Part B: B1 and B2 done 2026-11-25; B3 and B4 as those files are touched

Tests can render a component since 2026-11-25 (`@vue/test-utils` and `happy-dom`, with the owner's yes).

| # | Step | Kind | Status | Notes |
|---|---|---|---|---|
| B1 | Components that read a query, a store or the route take props instead | change | done (`37fc0ae`, `e10686a`) | `OrderLayout.vue` and `OfficeLayout.vue` moved to `views/`; new `views/OfficeNotice.vue` and `views/useLineEditing.ts` do the wiring. One intended difference: the product catalog is requested again for each next order. Was: all in `presentation/components/`. Office: `ConfirmNotice.vue`, `LineEditor.vue`, `OfficeLayout.vue`. Ordering: `OrderLayout.vue`, `TopBar.vue`, `LocationSwitch.vue`, `OrderBar.vue`, `OrderSummaryPanel.vue`. Through the send lock: `ProductRow.vue`, `QuantityControl.vue`, `HistoryRow.vue`. Clears the 14 import warnings; reading the route (`useRoute`, `useRouter`) is not seen by lint and is checked by review |
| B2 | The module-level stores become Pinia stores | change | done (`2fbc5b0`) | Now `ordering/state/sends.ts` and `office/state/notice.ts`. Was: `office/presentation/components/confirmNotice.ts`, `ordering/presentation/views/sendState.ts` (`review.ts` no longer holds state since 2026-11-23); each becomes a store in its feature's `state/` |
| B3 | Filters, tab and sort move into the URL | change | in part | Done 2026-11-26: the office's view in `DeskInbox.vue` and `OfficeListView.vue` (`?view`, kept through an order and back). Still to do: the desk's sort, and `CatalogView.vue`'s search text |
| B4 | Splitting the oversized components | change | to do | `DeskInbox.vue`, `ReviewView.vue`, `LineEditor.vue`, `ConfirmNotice.vue`, `OrderLayout.vue`; one job but long: `OrderTable.vue`, `OrderDetail.vue`, `PhoneQueue.vue`, `SenderContact.vue`; borderline: `HistoryView.vue` |
| B5 | One shared button component | change | to do | Buttons are written out class by class in about 30 files. Add `shared/ui/AppButton.vue` with `kind` (primary, soft, outline, attention) owning sizes, the `raised` lift, focus and disabled looks, and move each screen's buttons onto it as that screen is touched. Agreed with the owner 2026-11-26, after the `raised` utility was added |

## Where this stands (2026-11-25)

B1 and B2 are done. Tests pass (44 files, 375 tests), the type check passes, and lint passes with 5 warnings (the ratchet): 3 size signals (`DeskInbox.vue`, `ReviewView.vue`, `LineEditor.vue`; B4) and 2 entry files outside `src/app`. Of 32 deliberate breakages, the tests caught all but one, a guard that is duplicated. Every browser sweep was run against the branch, and all on-screen text was compared with `main` in 264 states: identical. The sweeps' only failures are the 22 recorded before this work (10 `rows`, 12 false flags in `icons`); the 12 low ratios `contrast` lists (words on the sliding pill) are identical on `main`. Next: B3 and B4 as those files are touched.

## After Part A (2026-11-22)

Part A is done and merged into `main` with a merge commit (`21d6cb7`), so the six steps stay visible in history. Both `main` and `frontend-architecture-migration` are pushed to GitHub. After the merge, on `main`: lint passes with 19 warnings (the ratchet), the type check passes, tests pass (21 files, 163 tests), and the build passes with placeholder settings.

Before merging, the branch was compared with `main` in a browser, at phone, tablet and desktop widths: screenshots of every screen, five behaviour flows, and a wider run across appearances and text sizes, layout, scrolling, product search, every control, the confirm notice, "reviewed", the send lock and every prototype state (2,025 comparisons). Nothing differed beyond rendering noise, proven by comparing each side against itself. The record is in `stellara-skills/research/` (`2026-11-22-distributor-order-portal-frontend-migration-comparison.md`, with its noise proof and video list).

The 19 warnings left: 14 component imports of `data/` or view wiring (Part B, B1), 3 size signals (`DeskInbox.vue`, `ReviewView.vue`, `LineEditor.vue`; Part B, B4), and 2 entry files outside `src/app` (`src/main.ts`, `src/App.vue`).

Next: Part B is to do. Nothing starts until the owner approves it, or one of the items under "Waiting on the owner".

Left as they were: the saved critiques in `.impeccable/critique/` name files by their old paths. They are records of past reviews.

## Exceptions (approved by the owner)

| ID | File or folder | Rule | Reason | Approved | Revisit when |
|---|---|---|---|---|---|
| FA-EX-001 | `supabase/functions/_shared/core` (`@core`) | Pure rules live in a feature's `model/` or in `shared/lib` | Pure rules are shared by the browser and the server, so they live once, beside the server code (decision of 2026-11-20). Permanent. Lint has a `core` layer that every layer may import | 2026-11-22 | The server stops sharing rules with the browser |
| FA-EX-002 | `src/features/ordering/state/draft.ts` | State that survives a reload is server state or URL state | The draft order is device-only state in Pinia and must survive a closed app (decision of 2026-11-20). Permanent. No lint rule is switched off: lint does not check this | 2026-11-22 | Drafts are saved on the server |
| FA-EX-004 | `src/shared/**` | `shared/` is split into `ui/` (components), `lib/` (pure helpers and composables) and `api/` | The project's shared code is one flat folder beside `api/`; splitting it would move about 60 files and every import for no change in what may import what. The import rules are unchanged: `shared` still imports no feature. Owner's decision, 2026-11-27 | 2026-11-27 | `src/shared` grows past about 100 files, or a second app reuses it |
| FA-EX-003 | `src/prototype/**`, `src/features/*/prototype/**` | Every file belongs to a layer; no cross-feature import | The prototypes stand in for the database until the real adapter exists, share one order book by decision (2026-11-20), and leave production builds. Permanent while they exist. The two import rules are off for these folders in `eslint.config.ts` | 2026-11-22 | The prototypes are deleted |
| FA-EX-005 | `src/features/notifications/presentation/views/SmsOptInView.vue` | `ToggleSwitch` is the one control for on and off; no checkbox | US carriers review the public text-message opt-in page and expect a checkbox the person ticks, never ticked in advance; a switch risks a rejected registration. The app's own Avisos switches and the first-login card keep the house rule. Owner's decision, 2026-12-01 | 2026-12-01 | Carriers accept a switch on an opt-in page |

## Waiting on the owner

- Not in Part A or Part B, undecided: move `src/main.ts` and `src/App.vue` into `src/app` (2 warnings); move the pure rules that sit in `presentation/` (`inbox.ts`, `history.ts`, `search.ts`) into `model/` with their tests.
