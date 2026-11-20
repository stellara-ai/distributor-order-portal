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
9. `docs/proven-options.md` lists each stack choice and how far it has been proven. It is the reference for starting future apps.
10. `docs/poc-reference.md` maps each feature to the proof-of-concept file that already solved it, and lists the differences still to settle. Read it before building any feature it names.
11. `docs/poc-spec-input.md` and `docs/poc-stack-notes.md` are the proof of concept's product decisions and lab notes. They are inputs, not the spec of record.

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
- Backend: Supabase (Postgres, Auth, Storage, Edge Functions)
- Database changes: versioned SQL migrations only
- Hosting for the web app: to be confirmed in phase 0 by the hosting test (Votel or Cloudflare Pages). Only the built `dist` output is deployed
- Package versions and project tooling are chosen in phase 1 task 1 from current documentation, not assumed here

## Architecture (see the blueprint skill for detail)

Four layers, dependencies point downward only:

1. **Presentation:** screens and components. No business rules, no secrets, no direct database writes.
2. **Application:** one use-case function per business action (`submitOrder`, `confirmOrder`, `createInvoice`). Validates input, checks permission, runs the transaction. Screens, the order assistant, the admin chat and background jobs all call these same functions.
3. **Domain:** types and pure business rules (pricing, totals, status transitions). No I/O, no imports from other layers.
4. **Infrastructure:** database access per entity, and adapters behind interfaces the app owns (speech-to-text, AI model, email, print, accounting, CRM).

Code is organized by feature (`orders/`, `invoices/`, `catalog/`), each with its own layers and a public index.

## Votel

- Votel is used for hosting (if the test passes), sending email, and later CRM sync and campaigns. It is never the database or the backend.
- Before any Votel work, read `docs/votel/README.md`, then only the one file for the task.
- Each Votel connection acts in one account. Run `whoami` and state the account before any write.
- Code flows one way, GitHub to Votel. Never connect Votel's GitHub sync to this repository, and never let Votel's assistant edit this codebase.
- App secrets stay in Supabase. Votel "Public" variables may hold browser-safe values only.
- Publishing, sending email or SMS, and deleting in Votel need the owner's explicit approval.
- When a Votel behavior is verified or an UNVERIFIED item is settled, update the matching file in `docs/votel/` with the source and date.

## Reusable lessons

This repository is also where lessons are collected for future apps. What is learned here about hosting, Votel, Supabase, login, email and deployment will later be extracted into a reusable starting point in the `stellara-ai/stellara-skills` repository, so the next similar app does not repeat these tests.

- When a test settles a question, record the result in `docs/platform-notes.md` or `docs/votel/` with the source and date, and mark it verified.
- Then update the matching row in `docs/proven-options.md`. Promote a row to Proven only when a real test produced the result, and name the evidence. A vendor's or an assistant's claim is not evidence.
- Write those notes in general terms. State what works and what does not for any app on this stack, and keep details specific to this product or its clients out of them.
- Keep product-specific material in `docs/build-spec.md`, `docs/roadmap.md` and `docs/build-plan.md`.
- Record failures as well as successes. A route that was tried and rejected is a lesson too.
- The extraction itself is on the Parked list in `docs/roadmap.md`. Do not start it until it is assigned to a phase.

## Rules that must never be broken

- **Tenant isolation.** Every table has `business_id`. Row-level security is on for every table. Client users see only their own locations.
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

## Commands

To be filled in during phase 1 task 1, once the tooling is chosen: install, dev, test, lint, type check, build, migrate, deploy.
