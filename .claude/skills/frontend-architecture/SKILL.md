---
name: frontend-architecture
description: "House rules for how a Vue or React app is laid out: feature folders and what may import what, one data-access layer between components and the API, one home each for server state, global client state and local state, when a component must be split, how inputs behave on touch devices (search drawers, keeping the focused field above the keyboard, bars anchored to the keyboard), how screens move, the states every data area and action button shows (loading, empty, error, refreshing, busy), and where actions, sheets and notices sit, with the motion standard (Emil Kowalski's skills, Vaul's sheets). Use when scaffolding a new Vue or React project (including from an empty folder), adding a feature or screen, deciding where a file, store, composable or hook belongs, refactoring structure, reviewing or auditing frontend code architecture, or migrating an existing Vue or React app to these rules in stages, or deciding how a screen loads, reports an error, confirms an action or opens a sheet. Reads package.json to pick Vue or React and loads the matching framework skills. Not for visual design, styling or accessibility review in general (Impeccable and the Emil Kowalski skills cover how a screen looks and the detail of each motion), and not for backend, database or API design: production-app-blueprint sets those."
---

# Frontend architecture

Version: v3.1 · 2026-11-27 (v3.1: rules 8 and 9 trimmed to what must exist and where, their detail in `references/ui-states.md`; v3.0: rules 7 to 9, moving between screens, UI states and feedback, placement, sheets and motion; v2.0: rule 6, inputs on touch devices; v1.0: first version: five rules, scaffold, review and retrofit modes) · Decisions: `DECISIONS.md` in the stellara-skills repo.

How a Vue or React app is laid out, so that any feature can be changed, moved or deleted without reading the others. The rules are few and each has a reason; apply the reason when a case does not fit the wording.

## Where this skill sits

- **Above it:** `production-app-blueprint` sets the four layers, use cases as the only write path, validation, the single error shape and the Definition of Done. This skill is its front-end detail and never overrides it. A project's own CLAUDE.md overrides both.
- **Below it:** the framework skills (`vue-best-practices` and `vue-pinia-best-practices`; a React skill if one is installed) decide how a component, composable, hook, store or test is written. This skill decides only where things live and what may import what.
- **Beside it, for motion:** Emil Kowalski's skills (`emilkowalski/skills`: `animate`, `gestures`, `emil-design-eng`, `choreograph`, `review-animations`) are the standard for how anything moves. Rules 7 and 9 say what moves and where it is built; those skills set each motion's detail.
- **Not here:** visual design, component internals, testing technique, anything on the server.

## Step 1: find the framework

Read `package.json` at the project root (in a monorepo, ask which app).

| Found | Do |
|---|---|
| `vue` in dependencies | Read `references/vue.md`. Load `vue-best-practices`, and `vue-pinia-best-practices` when the task touches a store. The Vue Router and testing skills are not part of the standard install; use them only if the project has them |
| `react` in dependencies | Read `references/react.md`. Use a React framework skill only if one is installed; do not install one unasked |
| Both | Ask which one the task is about |
| No `package.json` | An empty project. Read `references/scaffold.md` and ask which framework and stack before creating anything. Never guess |

Read only the reference for the framework found. If a Vue skill named above is not installed, say so once and carry on with `references/vue.md`.

The framework skills' examples sometimes fetch inside a component or a store, or keep server data in a store. Where an example of theirs disagrees with the rules below, the rules win; `references/vue.md` lists the known cases.

## Step 2: pick the mode

| The request | Mode | Read |
|---|---|---|
| Empty folder, "start a project" | Scaffold | `references/scaffold.md` |
| A new feature, screen, store, composable or hook | Add | The rules below and the framework reference |
| Moving or restructuring code in an app that already follows the rules | Refactor | The rules below; run the project's lint before and after |
| "Review", "audit", "check the architecture" | Review | `references/review-checklist.md` |
| An existing app that does not follow the rules | Retrofit | `references/retrofit.md`. If the project has a migration file, read it first and resume from it |

## The nine rules

### 1. Feature folders, and one direction for imports

```
src/
  app/                 router, providers, app shell
  features/<name>/
    index.ts           the feature's public surface
    model/             types and pure rules
    data/              API calls, query keys, composables or hooks over them
    state/             this feature's client store, only if it needs one
    presentation/
      views/           route-level: fetch and wire
      components/      render props, emit events
  shared/
    api/               the one API client
    ui/                components used by several features
    lib/               pure helpers
```

- `app` imports features through their `index.ts` only, and `shared`.
- A feature imports `shared`. It never imports another feature, and never `app`. This includes type-only imports.
- `shared` imports no feature.
- Inside a feature, imports point down: `views` → `components`, `data`, `state`, `model`; `components` → `components`, `model`; `data` and `state` → `model`; `model` → nothing but pure helpers in `shared/lib`.
- Two features need the same thing: move it to `shared`, or have `app` compose them (a route or a parent passes one feature's output to the other as props).

**Why:** with one direction, the import graph cannot form a cycle, and the cost of changing a feature stays inside its folder. A cross-feature import, even of a type, makes two features change together for ever. The `index.ts` exists so `app` depends on what a feature offers, not on how it is built.

### 2. One data-access layer

- Only `data/` talks to the API client in `shared/api`. Views call a composable or hook from `data/`. Components call nothing.
- No `fetch`, axios, Supabase client or other network call anywhere else.
- A write calls a server use case. The browser may repeat a rule for a faster answer (a disabled button), but never holds one the server does not also enforce.
- `data/` maps the server's errors to the project's one error shape, so views show a message and never parse a response.

**Why:** when the API changes there is one place to change; errors are handled once; and anything in `presentation/` can be tested by passing it data.

### 3. Every kind of state has one home

| Kind | Vue | React |
|---|---|---|
| Server state (anything the server owns) | TanStack Vue Query, in `data/` | TanStack Query, in `data/` |
| Global client state (signed-in user, a draft, language) | Pinia, in `state/` | Zustand, in `state/` |
| Shareable view state (filter, tab, page, sort) | The URL | The URL |
| Local state (open or closed, a field's text) | `ref` in the component | `useState` in the component |

- Server data is never copied into a store. If a store needs a server value, it keeps the ID and the view reads the rest from the query.
- Before adding a store, ask whether the state survives a reload (then it is server state or the URL) and whether a second screen reads it (if not, it is local).

**Why:** two copies of the same data drift apart, and a stale screen is the bug that results. The URL holds view state because a person can then reload, go back and share a link.

### 4. Views wire, components render

- A view (in `views/`) is what a route points to. It reads queries, stores and the route, and passes plain values down.
- A component (in `components/`) takes props and emits events. It imports no query and no store, and does not read the route. A link to another page is fine.
- Consider a split when any of these is true. They are signals that one file is doing two jobs, not limits to hit:
  - the file passes about 200 lines, or its template or JSX passes about 100;
  - it takes more than 7 props;
  - it fetches data and also holds more than trivial markup;
  - a composable or hook passes about 150 lines.
- A cohesive file over a number stays as it is: say so and say why. A split that only adds forwarding is worse than the long file.

**Why:** a component that only renders can be reused, tested with plain props and restyled without touching data. The numbers exist to prompt the question early; cohesion decides the answer.

### 5. The framework decides the detail

Everything about how to write a component, composable, hook, store, route or test comes from the framework reference and the framework skills, not from this file. Where a framework skill and these rules disagree about where something lives, these rules win; about how it is written, the framework skill wins.

### 6. Inputs on touch devices: three patterns, built once

On a touch device (`(pointer: coarse)`), every text input follows one of three patterns, chosen by what the input does. Each pattern is built once in `shared/` and used everywhere. Never fix one screen for one browser.

| The input | Pattern |
|---|---|
| Filters or reveals results below it: a search, add a product, pick a customer or a location | Opens in a **full-screen drawer with the input pinned at the top**. The results area keeps a minimum height, and when nothing matches it says so ("No match for '{query}'") and offers the way forward where there is one (add it as new, ask for it) instead of collapsing |
| A form field or an inline edit: name, phone, note, quantity | **Stays in place.** One shared helper, installed once in `app`, keeps the focused field visible above the keyboard by measuring `visualViewport`. Number fields use `inputmode="decimal"` (`numeric` for digit-only codes) |
| Anchored to the bottom of the screen: a chat box, an AI command bar | **Stays just above the keyboard,** positioned from `visualViewport` (its height and offset), not from the bottom of the page |

No exception for a search that filters a whole page's list: whenever typing changes how tall the list below is, the field is at risk from the keyboard, so on touch it opens the drawer too. Move that same list into the drawer while searching (Vue `Teleport`, a React portal); do not build a second copy of it.

And for the whole app:
- The viewport meta tag includes `interactive-widget=resizes-content`.
- Full-height layouts use `dvh` (`min-h-dvh`), never `vh`.
- With a mouse and keyboard (`(pointer: fine)`), the same inputs may stay as dialogs or inline: the patterns are for touch.

Where they live: the drawer is a shared component (`shared/ui/`); the keep-visible helper and the keyboard-anchored position are composables or hooks in `shared/lib/`. A screen picks the pattern; it does not reimplement it.

A screen counts as done only after it was tried on iPhone Safari, iPhone Chrome and Android Chrome with the keyboard open, including a search that finds nothing.

**Why:** on iPhone the keyboard does not shrink the page, it covers it, so a list under a search collapses or hides behind the keyboard and a field near the bottom disappears. Android resizes the page instead. A fix made per screen and per browser is forgotten on the next screen; one pattern per kind of input is not. The empty message keeps the screen from jumping and tells the person why nothing is there.

### 7. Moving between screens: like a phone's own apps, built once

Screens change the way native apps do, from one shared route stage installed once in `app` (Vue: a `RouterView` inside a `Transition`; React: the router's outlet in an animation wrapper). A screen never animates its own arrival.

| Between | Motion |
|---|---|
| A list and what it opens (deeper), and back | **Push:** the new screen slides in from the trailing edge over the old one; Back slides it away the same way |
| Tabs under one tab bar | **None:** the tab changes in place, as on iOS and Android |
| Anything else | A short slide and fade |

- Each route declares how deep it sits (`meta.depth`: a list 0, what it opens 1, and on) and, for screens under one tab bar, the bar's name (`meta.tabs`). The stage picks the motion from those; nothing is decided screen by screen.
- Short (about 250 ms), on transform and opacity only, and off when the device asks for reduced motion.
- A change of the URL's query alone (a filter, the row last opened) keeps the screen in place: it is not a new screen.
- Going back to a list shows the item last opened chosen and scrolled into view, kept in the URL (rule 3), so Back always lands where the person left.
- Inside a screen, a checklist works the same everywhere: a tapped row is marked where it is; about a second after the last tap it slides to where done rows go and the rows below close the gap; a short Undo follows. Nothing moves under a tap in progress. Built once: a list transition in `shared/` (Vue `TransitionGroup`, React an animated list) and a hold-then-move helper; a screen uses them, it does not animate its own rows.

**Why:** people know these motions from every app on their phone; they say "deeper" and "back" without words. Built once and driven by the routes, every new screen moves correctly on its first day, and no screen drifts into a motion of its own.

### 8. UI states and feedback: five states, one button, built once

Every area of a screen fed by the server, and every button that waits for it, says what is happening the same way on every screen, through pieces built once in `shared/`. A screen uses them; it never draws its own loading line or borrows another screen's words.

- **Loaders:** chosen by the wait and whether the layout is known; shown only after 250 ms and, once shown, for at least 400 ms, through one timing helper.
- **Five states for every data area:** loading, loaded, empty (with the next step), error (with Try again), refreshing. **An error never replaces data:** a failed refresh keeps it on screen with a notice; the error state is only for an area with nothing to show.
- **One async button** for every action that waits: off at once, busy for screen readers, a spinner with its words (alone when icon-only), never changing size.
- **Errors inline,** beside what failed, mapped once to one error shape with one message per language. Notices only for Undo, Saved and Sent.
- **Offline:** what is on screen stays readable; only actions safe to repeat, with an ID made on the device, wait for the signal; money and numbering are blocked with a reason.

`references/ui-states.md` has the loader table, the button and notice detail, the building blocks with their interfaces, and the checks.

**Why:** a loading line written per screen drifts (one screen ends up saying "Loading orders…" over settings), a blanked list after a failed refresh hides what the person was looking at, and a button that does not change when pressed gets pressed twice. One set of pieces makes every new screen behave correctly on its first day.

### 9. Placement, sheets and motion

On a phone, placement follows the thumb, and things move the way the phone's own apps do.

- **The main action** sits in one sticky bottom action bar, with a slot kept for a command or microphone button. Information and rare actions at the top; destructive actions away from common ones.
- **Confirms and choices are bottom sheets on a phone,** safe choice nearest the thumb; never a centered confirm on a phone.
- **Targets at least 44 by 44 points;** safe areas from one shared utility.
- **Notices float in one place,** above whatever bar is at the bottom.
- **One sheet component the app owns,** with Vaul's motion inside it and the library behind it swappable; screens use only that component. Every gesture has a visible alternative.
- **Motion is small,** confirms an action, never makes anyone wait, runs on transform and opacity, and is off under reduced motion. Its detail comes from the Emil Kowalski skills; the sheet's values are in `references/ui-states.md`.

**Why:** a phone is held in one hand; what is pressed most must be where the thumb already is, and what moves must move as the rest of the phone does, or the app feels like a website. A sheet built once, with its motion inside, means no screen invents its own.

## The lint config carries rules 1, 2 and 4

`references/lint-boundaries.md` holds the ESLint config that enforces the import directions, the single API layer and the no-store-in-components rule. Scaffold installs it as errors; retrofit installs it as warnings and tightens it step by step. When lint and this file disagree, fix the config and say so; do not silence a rule in a file without an approved exception.

## When a rule does not fit

Say which rule, what it would cost to follow here, and what you propose instead. Do not bend it silently and do not force it. If the person agrees, record the exception where the project keeps its decisions (in a retrofit, the migration file's exceptions table), with the reason and what would make it worth revisiting. Review mode skips recorded exceptions and reports how many it skipped.

## Finishing any task in this skill

Run the project's lint, type check and tests, and report each as pass, fail or not applicable with the reason. Never report a check as passing without having run it.
