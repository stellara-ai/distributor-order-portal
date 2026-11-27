# Review mode: auditing a Vue or React app

Report what is wrong, where, and how much it matters. Change nothing unless asked.

## Before the checklist

1. Find the framework (SKILL.md, step 1) and read its reference.
2. Read the project's CLAUDE.md and decision log. A recorded decision that differs from a rule here is not a finding.
3. Read the migration file if there is one (`docs/frontend-migration.md` or `FRONTEND-MIGRATION.md`). Skip every approved exception in it and count them.
4. Run the project's lint. If the house lint config is installed, its output is the list of mechanical findings. If it is not, run it from a temporary config outside the project (see `retrofit.md`, "Dry run") so nothing in the project changes.
5. Scope: the whole app unless the person named a feature, a folder or a diff.

## Checklist

Mark each check pass, fail or not applicable with the reason. A check you did not run is "not run", never "pass".

**Folders and imports (rule 1)**
- [ ] Source files are in `app`, a feature layer or `shared`; nothing grouped by file type at the top level
- [ ] No feature imports another feature, including type-only imports
- [ ] `shared` imports no feature; no feature imports `app`
- [ ] `app` imports features through `index.ts` only
- [ ] Inside each feature, imports point down (views → components, data, state, model)
- [ ] Each `index.ts` exports what `app` needs and nothing more
- [ ] No import cycle

**Data access (rule 2)**
- [ ] Network calls only in `data/` and `shared/api`
- [ ] One API client; no second client or direct SDK use elsewhere
- [ ] Writes call a server use case; no business rule exists only in the browser
- [ ] Errors are mapped once in `data/`; views do not parse responses

**State (rule 3)**
- [ ] No server data copied into a store (look for a store action that fetches, or a watcher that copies query data into a store)
- [ ] Each store holds client state that more than one screen reads
- [ ] Filter, tab, page and sort that should survive a reload are in the URL
- [ ] No module-level mutable state used as a hidden store

**Components (rule 4)**
- [ ] Components import no query and no store, and do not read the route
- [ ] Views pass plain values down; they hold little markup of their own
- [ ] No business rule in a view or component (it belongs in `model/` or on the server)
- [ ] Size signals: files over about 200 lines, templates or JSX over about 100, more than 7 props, composables or hooks over about 150. For each, judge cohesion and say which it is: doing two jobs, or long but one job

**Inputs on touch devices (rule 6)**
- [ ] Every input that filters or reveals results below it opens in the shared full-screen drawer on touch, input at the top, with a minimum results height and a "No match" message; a search over a whole page's list included
- [ ] Form fields and inline edits rely on the one shared keep-visible helper installed in `app`; no screen has its own keyboard fix
- [ ] Bottom-anchored inputs are positioned from `visualViewport`, not from the bottom of the page
- [ ] Number fields have `inputmode="decimal"` (`numeric` for digit-only codes)
- [ ] The viewport meta tag has `interactive-widget=resizes-content`; no `100vh` or `h-screen` for full-height layouts
- [ ] The screens were tried on iPhone Safari, iPhone Chrome and Android Chrome with the keyboard open, including a search with no results. If not, report "not run", never "pass"

**Moving between screens (rule 7)**
- [ ] One shared route stage moves every screen; every route sets `meta.depth`, and screens under one tab bar share `meta.tabs`; no screen animates its own arrival
- [ ] Back to a list shows the item last opened chosen and in view, kept in the URL
- [ ] Checklists mark a tapped row in place and settle it about a second after the last tap, with Undo, through the shared list transition and hold helper

**UI states and feedback (rule 8)**
- [ ] Every data area uses the shared region pieces: loading (after 250 ms, at least 400 ms), loaded, empty with a next step, error with Try again, refreshing; no screen writes its own loading line or borrows another screen's words
- [ ] A refresh that fails keeps the data on screen with a "could not refresh" notice; the error state appears only with nothing to show
- [ ] Every button that waits uses the shared async button: off at once, `aria-busy`, spinner with words (alone when icon-only), fixed size, inline error on failure
- [ ] Errors are shown inline beside what failed; notices only for Undo, Saved and Sent; failed actions mapped to the one error shape
- [ ] Offline: only actions safe to repeat, with a device-made ID, are kept for later; money and numbering are blocked with a reason
- [ ] Each state was seen on a slow network and offline, in each language. If not, report "not run", never "pass"

**Placement, sheets and motion (rule 9)**
- [ ] The main action is in the one sticky bottom action bar (safe area, keyboard aware, command slot); destructive actions are away from common ones
- [ ] Confirms and choices are bottom sheets on a phone, safe choice nearest the thumb; no centered confirm on a phone
- [ ] Targets at least 44 by 44 points with space between; safe areas from one shared utility
- [ ] Every sheet and drawer goes through the one sheet component with Vaul's motion (0.5 s, `cubic-bezier(0.32, 0.72, 0, 1)`, drag to dismiss at 25 % or 0.4 px/ms, the screen behind scaled back); every gesture has a visible alternative
- [ ] Motion runs on transform and opacity, confirms an action, never makes anyone wait, and is off under reduced motion

**Enforcement**
- [ ] The house lint config is installed, and at what level (errors, or warnings with a ratchet)
- [ ] The project's CLAUDE.md states the rules

## Reporting

Group findings by rule. For each finding:

- **Severity:** blocker (a rule the lint config enforces as an error, or anything that makes the next change unsafe: a cycle, server data in a store), should fix (a clear breach with contained cost), nice to have (a size signal, a naming drift).
- **Where:** `path:line`. For a group of the same kind, list each place; do not write "and others".
- **What and why:** one line on what is wrong and one on what it costs.
- **Fix:** the smallest change that clears it.

End with: counts per rule and per severity, the number of approved exceptions skipped, every check marked "not run" with the reason, and what you would fix first. Do not report a finding you have not opened the file to confirm; a lint line is confirmed, a guess from a file name is not.

If the app needs more than a handful of fixes, offer retrofit mode. Do not start it unasked.
