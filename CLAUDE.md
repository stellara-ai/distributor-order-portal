# Distributor Order Portal

Multi-tenant ordering, invoicing and delivery-confirmation app for wholesale distributors. First business: LAMO Distributor (Miami). Built to be resold to other distributors.

## Read these first

1. `docs/roadmap.md` is the single source for build order and phase gates.
2. `docs/build-spec.md` is the feature and data spec.
3. `docs/ai-first-design.md` holds the AI design principles and guardrails.
4. `docs/build-plan.md` is the task list for the current phase.
5. `.claude/skills/production-app-blueprint/SKILL.md` is the engineering baseline and Definition of Done.
6. `docs/platform-notes.md` holds facts checked against Supabase, Intuit and hosting documentation.
7. `docs/votel/README.md` is the entry point for anything involving Votel.
8. `docs/hosting-test.md` describes the phase 0 test app and its checks.
9. `docs/architecture.md` is the one-page architecture note: layers, isolation, outside services, sensitive data, deferred decisions, and the words used in the code.
10. `docs/proven-options.md` lists each stack choice and how far it has been proven. It is the reference for starting future apps.
11. `docs/poc-reference.md` maps each feature to the proof-of-concept file that already solved it, and lists the differences still to settle. Read it before building any feature it names.
12. `docs/poc-spec-input.md` and `docs/poc-stack-notes.md` are the proof of concept's product decisions and lab notes. They are inputs, not the spec of record.
13. `docs/onboarding-a-business.md` is the checklist for setting up a new business: Votel sub-account, domain and email, the import, texting registration, WhatsApp, support email and go-live, with LAMO's state at each step.

If the docs disagree, the roadmap wins on scope and order, the spec wins on behavior. Raise the conflict instead of guessing.

## Proof of concept

A throwaway test app proved this stack before the product was built: `stellara-ai/hosting-test-weather`, frozen at the tag `poc-complete` (2026-11-19). It covered Votel hosting, invite-only sign-in by emailed code through Votel, secrets, tenant isolation, branding, a server-built invoice PDF, an MCP server that outside AI apps sign in to as a user, signatures on a phone, and printing by email.

- **Reuse, don't rebuild.** For any feature listed in `docs/poc-reference.md`, start from the proof-of-concept file it names and adapt it to this repository's layers, `business_id` naming and translation files.
- **Settle first.** `docs/poc-reference.md`, "Differences to settle", lists where the proof of concept and these docs disagree. Do not merge `docs/poc-spec-input.md` into `docs/build-spec.md` until the owner has decided each one in `docs/decisions.md`.
- **Read it, never build on it.** Do not add code to the proof-of-concept repository.

## Working rules

- **Work only on the current phase.** The current phase and task are recorded at the top of `docs/build-plan.md`. Do not build anything from a later phase, even if it looks easy.
- **New ideas go to the Parked list** in `docs/roadmap.md` with a proposed phase. They are not added to the current phase.
- **A task is done only when its check passes** and you have actually run it. Report each check as pass, fail, or not applicable with the reason. Never report a check as passing without running it.
- **Before writing code against any library or service, fetch its current documentation** (Context7 if connected, otherwise the official docs). Do not rely on memory for Supabase, Vue tooling, the AI provider SDKs, PrintNode or Intuit APIs.
- **Ask before** adding a dependency, changing the database schema outside a migration, or changing anything in `docs/`.
- Keep `docs/decisions.md` updated: one dated line per decision, with the reason.

## Stack

- TypeScript everywhere, strict mode
- Web app: Vue 3 with Vue Router and Pinia, Tailwind CSS, installable on phones, static build
- UI: Tailwind 4 layout utilities and `@theme` tokens for layout, spacing and brand colors. Nuxt UI 4 for interactive and complex components (dialogs, drawers, menus, forms, tables, date pickers, toasts). The client's ordering screen and the signature pad are hand-built on Tailwind. Do not add another UI component library without asking
- Server data in the browser: TanStack Vue Query. Device-only state (signed-in user, draft order, language): Pinia
- Backend: Supabase (Postgres, Auth, Storage, Edge Functions)
- Database changes: versioned SQL migrations only
- Hosting for the web app: to be confirmed in phase 0 by the hosting test (Votel or Cloudflare Pages). Only the built `dist` output is deployed
- Tooling (chosen in task 1.1, 2026-11-20): Vite 8, Vitest 4, ESLint 10, vue-tsc, vue-i18n 11 with its lint plugin. To add at first use: zod 4 (validation), vite-plugin-pwa 2 (installable), Playwright (end-to-end), supabase-js 2 and the Supabase CLI, Pinia

## Architecture (see the blueprint skill for detail)

Four layers, dependencies point downward only:

1. **Presentation:** screens and components. No business rules, no secrets, no direct database writes.
2. **Application:** one use-case function per business action (`submitOrder`, `confirmOrder`, `createInvoice`). Validates input, checks permission, runs the transaction. Screens, the order assistant, the admin chat and background jobs all call these same functions.
3. **Domain:** types and pure business rules (pricing, totals, status transitions). No I/O, no imports from other layers.
4. **Infrastructure:** database access per entity, and adapters behind interfaces the app owns (speech-to-text, AI model, email, print, accounting, CRM).

Code is organized by feature (`orders/`, `invoices/`, `catalog/`), each with its own layers and a public index.

**Every change to data runs on the server.** Use cases live in `supabase/functions/_shared` and are called by the screens, the MCP server and the chat alike. The browser reads through row-level security and writes only by calling a use case; it never holds a business rule that the server does not also enforce. Pure rules and schemas shared by browser and server live in `supabase/functions/_shared/core`, which the browser imports as `@core`. Where each layer lives: presentation in `src/features/<feature>/presentation`, application in `supabase/functions/_shared/use-cases`, domain in `supabase/functions/_shared/core`, infrastructure in each feature's `data/` module, the adapters and the migrations. See `docs/architecture.md`.

## Votel

- Votel is used for hosting (if the test passes), sending email, and later CRM sync and campaigns. It is never the database or the backend.
- Before any Votel work, read `docs/votel/README.md`, then only the one file for the task.
- Each Votel connection acts in one account. Run `whoami` and state the account before any write.
- Code flows one way, GitHub to Votel. Never connect Votel's GitHub sync to this repository, and never let Votel's assistant edit this codebase.
- App secrets stay in Supabase. Votel "Public" variables may hold browser-safe values only.
- Publishing, sending email or SMS, and deleting in Votel need the owner's explicit approval.
- When a Votel behavior is verified or an UNVERIFIED item is settled, update the matching file in `docs/votel/` with the source and date.
- Votel pieces this app needs are named and packaged by the rule in `docs/votel/app-services.md`: one snapshot for the product (`Distribution · Order Portal`), one services agent with a workflow per service, a separate agent only for what talks to people, built and changed only in the agency account.

## Reusable lessons

This repository is also where lessons are collected for future apps. What is learned here about hosting, Votel, Supabase, login, email and deployment will later be extracted into a reusable starting point in the `stellara-ai/stellara-skills` repository, so the next similar app does not repeat these tests.

- When a test settles a question, record the result in `docs/platform-notes.md` or `docs/votel/` with the source and date, and mark it verified.
- Then update the matching row in `docs/proven-options.md`. Promote a row to Proven only when a real test produced the result, and name the evidence. A vendor's or an assistant's claim is not evidence.
- Write those notes in general terms. State what works and what does not for any app on this stack, and keep details specific to this product or its clients out of them.
- Keep product-specific material in `docs/build-spec.md`, `docs/roadmap.md` and `docs/build-plan.md`.
- Record failures as well as successes. A route that was tried and rejected is a lesson too.
- The extraction itself is on the Parked list in `docs/roadmap.md`. Do not start it until it is assigned to a phase.

## Rules that must never be broken

- **A product, not LAMO's build.** Before setting up any integration, account, key, template or workflow, ask whether it is product level (Stellara's, shared) or business level (each business's own). What is shared has one source of truth, with the business's details as blanks, pushed to each business's account. See `docs/architecture.md`, "Product level or business level".
- **Tenant isolation.** Every table has `business_id`. Row-level security is on for every table. Client users see only the locations their membership lists: one, several, or all of their client's.
- **AI proposes, code commits.** Model output is untrusted input. Prices, totals, invoice numbers, roles and tenant IDs always come from the database and code, never from a model or from the client.
- **Secrets.** Only Supabase's publishable key may appear in browser code. Everything else lives in Supabase secrets. Nothing secret in the repository.
- **Idempotency.** Order submission, invoice creation, print jobs and outbound messages must be safe to retry.
- **Invoices are locked once issued.** A wrong invoice is voided and replaced, or revised under the same number with every earlier version kept, as the business chooses; partial corrections use credit memos. Nothing issued is changed without keeping the original.
- **No hardcoded screen text.** Every string comes from the English and Spanish translation files. A missing translation fails the build.
- **Invoices never show a discount line, field or wording unless a discount was applied.**
- **No real customer data in tests, fixtures or the repository.**

## Quality bar

- No placeholder functions, dead code, commented-out blocks, or fake data in production paths.
- No swallowed errors. One shared error shape. Users get a clear message in their language.
- Tests for domain rules, each use case with its permission checks, tenant isolation, and one end-to-end test per critical flow.
- Run lint, type check and tests before saying a task is complete.
- A feature is done only when its help is written: one source per task in `docs/help/`, holding the shared facts (what it does, who may, the rules, what follows), the steps on screen for people in English and Spanish, and its tool for AI agents, generated from the use case, its input schema and its permission. People read it in the app; agents get it through the MCP server. A test fails when a tool has no help or help names a tool that does not exist. Separate from the setup guide.

## Skills

Skills shape how the work is done. They never override this file or the blueprint skill.

| When | Skill | Use it for |
|---|---|---|
| Always | `production-app-blueprint` | What the app must contain, and the Definition of Done |
| Designing a module or its interface; business rules; debugging | `mattpocock/skills` (`codebase-design`, `tdd`, `domain-modeling`, `diagnosing-bugs`) | How each module is shaped and tested. Test first for pricing, numbering, invoice and permission rules |
| Before the first screens, and to audit finished ones | Impeccable | The design system (colors as brand variables, type, spacing, components), layout, wording, accessibility |
| While building every screen | `mobile-native` (`emilkowalski/skills`) | What makes a web app feel installed on a phone and right under a thumb |
| As each screen is finished | `emil-design-eng` (`emilkowalski/skills`) | Press feedback and the small details that make a screen feel responsive |
| Before a screen counts as done | `break-ui` (`emilkowalski/skills`) | Worst-case data: long Spanish names, huge quantities, an empty list, a missing price |
| One pass at the end of a phase, once the screens work | `emilkowalski/skills` (the animation skills) | Small animations that confirm an action |

- **One decision log.** Decisions go in `docs/decisions.md`, not in a second set of architecture records. The glossary of product terms (business, client, location, contact) is welcome.
- **Mobile first, every screen.** Design and build each screen for a phone first, the office's screens included. The layout then adapts to tablet and desktop widths with Tailwind's responsive utilities, using the extra width instead of stretching the phone layout. Check every screen at phone and desktop widths.
- **Touch first where orders are placed and invoices delivered.** The client's ordering screens, the delivery and signature screens, and the invoice shown at the door are built for touch: anything pressable is at least 44 by 44 points with space between neighbours, nothing depends on hover, and the main action sits within reach of the thumb. The office's other screens (catalog, price lists, settings, reports) stay mobile first and usable by touch, but may be denser and suited to a mouse and keyboard.
- **One look for a chosen row** in every list and table, the office's and the chef's: a light brand fill, never a thin outline. A square row (a table row, a list row edge to edge) also has a 4px bar on the left (`ui-chosen`); a rounded card has the fill alone (`ui-chosen-card`), since the bar would bend round its corners; a picture card (a favorite) has no fill and no halo, only its edge in a soft tone of the main color (`ui-chosen-ring`; owner, 2026-12-12). Going back to a list shows the row last opened this way, and keeps the filter it was opened from.
- **One pattern, one look, everywhere** (owner, 2026-12-04). A change to how a piece of the screen looks or behaves is made wherever that pattern appears: the office's, the customer's and the driver's screens alike. Before building, find every place it occurs (search the shared classes and components, such as `ui-segmented`, `scroll-fade-x`, `PillTrack`), say which will change, and change them in the same commit, through one shared class or component. Example: a fixed button at the end of a row that scrolls under it casts a shadow while something lies beneath (`ui-segmented-cap`).
- **Premium means fast and obvious** for kitchen staff on a phone: large tap targets, readable prices, few steps to send an order, and layouts that work equally well in Spanish. The design takes each business's own colors.
- **Animation is last and small.** It confirms an action, never makes anyone wait, and switches off when the device asks for reduced motion.
- **Four UI skills are always used for design and prototyping:** Impeccable, `mobile-native`, `emil-design-eng` and `break-ui`. The others (`gestures`, the animation skills) are used only when a screen calls for them.
- **Read a third-party skill before using it.**

## Commands

| Task | Command |
|---|---|
| Install | `npm install` |
| Run locally (reads `.env.development.local`; copy `.env.example`) | `npm run dev` |
| Tests | `npm test` |
| Lint (includes hardcoded-text and missing-translation checks) | `npm run lint` |
| Type check (fails if Spanish lacks an English key) | `npm run type-check` |
| Build to `dist` for production (reads `.env.production.local`) | `npm run build` |
| Build to `dist` for staging (reads `.env.staging.local`) | `npm run build:staging` |
| Preview the build | `npm run preview` |
| Upload the staging build to the LAMO Portal site, only on the owner's word ("ship it"): after `npm run build:staging` and copying `dist/index.html` to `dist/bunnycdn_errors/404.html`. The script reads the storage password from the macOS Keychain (service `lamo-portal-storage`), else asks. Then purge the cache with the Votel MCP `purge_cache` for the LAMO Distributor Portal site (whoami first); Votel's HTTP API has no purge. Ship the site before any migration that removes something: an open app takes a new build only when it starts, comes back after 30 minutes, or the person taps Reload. For a release that breaks older copies, raise `release` in `app-release.json` by one before building; older open copies then save nothing until reloaded. The script refuses unless the build is of the last commit, nothing is left uncommitted, and that commit's CI run passed | `scripts/upload-dist.sh` |

Migrate and deploy commands are added in the tasks that create them (1.7 and 1.3).

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `stellara-ai/distributor-order-portal`, through the `gh` CLI. `docs/build-plan.md` remains the task list for the current phase. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. Terms are in `docs/architecture.md`, "Words used in the code"; decisions are in `docs/decisions.md`. See `docs/agents/domain.md`.

<!-- stellara-frontend:start -->
<!-- stellara-frontend: mode=internal tag=frontend-v3.1.0 frameworks=vue -->
## Frontend architecture

This project follows fixed rules for how its Vue or React code is laid out. Once the lint config is in place (`eslint.architecture.js`), lint enforces most of them. Use the `frontend-architecture` skill for structure questions, new features and architecture reviews.

**Folders and imports**
- Code lives in `src/app`, `src/features/<name>` or `src/shared`.
- `app` imports a feature only through its `index.ts`. A feature never imports another feature or `app`. `shared` imports no feature.
- Inside a feature, imports point down: `presentation/views` → `presentation/components`, `data`, `state`, `model`.

**Data and state**
- Network calls only in a feature's `data/` folder, through the one client in `src/shared/api`.
- Server data lives in TanStack Query. A store (Pinia or Zustand) holds client state only.
- Filters, tabs, page and sort live in the URL. State used by one component stays local to it.

**Components**
- A view reads queries, stores and the route, and passes plain values down.
- A component in `components/` takes props and emits events. It imports no query and no store.
- About 200 lines in a file, 100 in a template, or 7 props is a prompt to ask whether it is doing two jobs.

**Inputs on touch devices**
- An input that filters or reveals results below it (search, add a product, pick a customer or location) opens in the shared full-screen drawer, input at the top; the results keep a minimum height and say "No match for '{query}'" when empty. One exception (owner, 2026-12-01): the customer's All products search is typed in place on every screen, the list filtering under the field; when nothing matches exactly it shows at most three products it may have meant, then the way to ask the office, all above the keyboard.
- Every other field stays in place; the one shared keep-visible helper keeps it above the keyboard. Number fields use `inputmode="decimal"`.
- Bottom-anchored inputs (chat, command bar) follow `visualViewport`. The viewport meta has `interactive-widget=resizes-content`; heights use `dvh`, never `vh`.
- Try each screen on iPhone Safari, iPhone Chrome and Android Chrome with the keyboard open, including a search with no results.

**Moving between screens**
- One shared route stage moves every screen, as a phone's apps do. Each route sets `meta.depth` (a list 0, what it opens 1); screens under one tab bar share `meta.tabs` and change in place. A screen never animates its own arrival.
- Back to a list shows the row last opened chosen and in view, kept in the URL. A checklist marks a tapped row in place, then settles it about a second after the last tap; tapped again, it comes back (no Undo notice; owner, 2026-12-12).
- Every list moves by keyboard: up and down through its rows, Home and End to the ends, Enter opens. A desk's menu beside its details opens the row moved to. Never while typing in a field.
- A row reached by the keyboard never shows an outline or border line: it looks chosen (fill and bar; fill alone in a menu that follows). This is the app-wide default in `main.css`; only the owner asks for lines.

**Loading, errors and buttons**
- Every data area uses the shared region pieces: a skeleton after 250 ms (at least 400 ms once shown), empty with a next step, error with Try again only when there is nothing to show; a failed refresh keeps the data under a "could not refresh" notice.
- Every button that waits uses the shared async button: off at once, `aria-busy`, a spinner with its words (alone when icon-only), never changing size.
- Errors are inline beside what failed. Notices only for Undo, Saved and Sent.
- A notice above a screen's content is a banner, never a card (owner, 2026-12-12): `TopBanner`, in one of four tones the same for every business (info blue, success green, warning amber, error red), never the brand's; about this screen it sits atop its content, about the whole app (view only, offline) full width under the top bar (`place="app"`). One exception (owner, 2026-12-12): while the office sees as a customer, a floating amber pill (`CustomerViewPill`) says so instead, in the top bar's middle on a wide screen and just under it narrower, so it takes no room. A tinted strip with its icon in a circle of its tone and its words, and at its end only round icon actions (`BannerAction`, also at the foot of picture cards): use 🛒 (filled, main color), yes ✓ (filled, green), edit ✎ (main-color tint), remove 🗑 (red tint), no ✕ (grey), each with its words spoken and as a tooltip. One that places an order or cannot be undone asks first in a sheet. Offline, only actions safe to repeat (with a device-made ID) wait for the signal.

**Placement, sheets and motion**
- The main action sits in the one sticky bottom action bar. Confirms are bottom sheets on a phone, safe choice nearest the thumb. Targets at least 44 by 44 points.
- A phone's bottom toolbar has five buttons and one shape on every screen (owner, 2026-12-04): back (or All), the screen's one lead tool, the Actions button in the middle (its icon in a circle tinted with the main color, icon and word in the main color, solid while the sheet is open; owner, 2026-12-06), the bell, the person. The lead stays in its place, greyed while it cannot be used and a spinner while it is on its way. The Actions sheet (the Action Center) is solid, near white with a breath of the main color, with every tool as a circle and its word, always the same ones in the same places: a circle tinted with the main color, icon in the main color, no shadow, where it can be used; grey and faint where it does not apply (`aria-disabled`, saying why when tapped), never faded; no tool takes a color of its own (the `--action-*` tokens in `main.css`); under the title, what it acts on; what cannot be undone last, apart in a faint red card of its own, asking in its own sheet. Nothing in the bar moves from one item to the next, so no placeholders and no moving icons. One component, `BarTools.vue`, with `barHub.ts`. The Action Center has its own look apart from every other sheet (owner, 2026-12-06): a business sets its tint (Auto, Light, Dark) and its glass under Brand, Action Center; it moves as every sheet does.
- Every sheet and drawer goes through the one sheet component, with Vaul's motion (0.5 s, `cubic-bezier(0.32, 0.72, 0, 1)`, drag to dismiss, the screen behind scaled back). Motion follows Emil Kowalski's skills and is off under reduced motion.

### Framework skills: house rules win

Where `vue-best-practices` or `vue-pinia-best-practices` disagrees with the rules above, the rules above win. In particular:

- **Network calls only in `data/`.** Their examples call `fetch` or an API module from components, watchers and store actions. Do not.
- **Pinia holds client state only, never server data,** regardless of "use Pinia for any non-trivial app". Server data lives in TanStack Query.
- **Components in `components/` never import a store,** whatever the Pinia skill's examples show. A view reads the store and passes values down.
- **View state lives in the URL only.** Do not mirror it into a store (their "hybrid" approach).
- **Their code examples are illustrations, not templates.** Type them strictly and check the imports before reusing one.
- **Ignore "always use `shallowRef` for primitives".** Use `ref`.

The skills are committed in this project, so a fresh clone needs no install step.
<!-- stellara-frontend:end -->

**Where these live in this project** (all in `src/shared`, one flat folder: exception FA-EX-004; every exception is in `docs/frontend-migration.md`, "Exceptions (approved by the owner)"):
- Screens: `RouteStage.vue` with the rules in `routeMotion.ts`; the chosen row is `ui-chosen` (`ui-chosen-card` on a rounded card); the checklist is the `ui-list` transition in `src/assets/main.css` with the hold helper `useSettling` (in the driver's Load screen; moved to `src/shared` when a second screen needs it).
- Lists by keyboard: `v-list-keys` (`listKeys.ts`) on the `<ul>` (or a wrapper of several), `{ follow: true }` for a desk's menu. The office's inbox and the customer's orders keep their own keys (right and left into and out of the open order).
- Touch inputs: `SheetDialog` with `search` is the full-screen drawer (field in its `pinned` slot); `useKeepFocusedVisible` in `keepFocusedVisible.ts` is the keep-visible helper, installed once in `App.vue`. No bottom-anchored input exists yet.
- Loading and errors: `useRegion`/`regionOf` (`region.ts`), `AsyncRegion`, `RegionNotice`, `useShownAfter`, `SkeletonShapes`, `LoadingSpinner`, `AsyncButton`, `toProblem` (`problem.ts`); shared words under `common` in the locale files. The plan and its progress: `docs/ui-states-plan.md`.
- Banners: `TopBanner` with `BannerAction`.
- Sheets and bars: `SheetDialog` (bottom sheet on a phone, centered dialog wider; `header` slot), `SideDrawer` (from the right), `ConfirmSheet`; `vaul-vue` is used only inside `SheetDialog` and `SideDrawer`. `BottomActionBar` (notice slot, reserved `command` slot) and `NoticeHost` (`#notice-host`, placed by `useBottomChrome`).
- On and off: `ToggleSwitch` is the one switch, for anything turned on or off (a row with its name, a line about it, and the switch). Several choices side by side (days, channels) are chips instead. No checkbox or other switch.
