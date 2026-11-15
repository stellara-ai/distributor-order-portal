---
name: "production-app-blueprint"
description: "Use when planning, scaffolding, building or reviewing any web app or backend so it follows a layered, production-grade baseline: architecture, security, errors, logging, backups, deployment, tests."
---

# Production App Blueprint

A baseline for small and mid-sized apps. The goal is production-grade work without over-engineering: every rule here must earn its place, and anything not needed yet is written down as a deferred decision instead of being built.

## How to use this skill

1. **New app or feature:** before writing code, produce a short architecture note (section 1) and get it confirmed.
2. **While building:** follow the layer rules (section 2) and the standards (sections 3 to 7).
3. **Before calling anything done:** run the Definition of Done (section 8) and report each item as pass, fail, or not applicable with a reason. Never report an item as passing without having checked it.
4. **Reviewing existing code:** audit against sections 2 to 7 and list findings by severity (blocker, should fix, nice to have) with file and line.

If a stack-specific skill is installed (for example Supabase, Postgres, React, or a security review skill), use it for the details. This skill sets the structure and the bar; it does not replace them.

## 1. Architecture note (one page, written first)

- What the app does and who uses it (roles)
- Tenancy: single business or multi-tenant, and how data is isolated
- The layers and where each lives (see section 2)
- External services, each with what happens when it is down
- Data that is sensitive, and where it is stored
- Deferred decisions: things deliberately not built yet, and the trigger for revisiting

## 2. Layers and boundaries

Four layers. Dependencies point downward only.

| Layer | Contains | Must not |
|---|---|---|
| **Presentation** | Screens, components, form state | Contain business rules, call the database directly for writes, or hold secrets |
| **Application (use cases)** | One function per business action, e.g. `submitOrder`, `confirmDelivery`. Validation, permission checks, transactions | Know about UI components or HTTP details |
| **Domain** | Types, business rules and calculations as pure functions (totals, pricing, status transitions) | Import from any other layer or do I/O |
| **Infrastructure** | Database access, and adapters for external services (AI, email, SMS, print, payments, CRM) | Contain business rules |

Rules:

- **Every business action is one use-case function** with typed input and output. Screens, scheduled jobs, webhooks and AI agents all call the same function. Nothing important exists only in a UI handler.
- **External services sit behind an interface** the app owns (for example `EmailSender`, `SpeechToText`). Swapping a vendor means writing one new adapter.
- **Database access goes through a small data-access module per entity,** not through queries scattered in components.
- **Validate at the boundary.** Every use case validates its input with a schema. Types are shared between front end and back end from one source.
- **Money and identifiers are computed by code from stored data.** Never trust a price, total, role or tenant ID sent by the client or produced by an AI model.
- **Modules by feature,** not by file type: `orders/`, `invoices/`, `deliveries/`, each with its own layers inside. A module exposes a public index; other modules import only from that.

Right-sizing: do not add a layer, abstraction or service until there are two real uses for it. No microservices, message queues, or dependency-injection frameworks for a small app. A plain function and an interface are enough.

## 3. Security

- **Authorization is enforced on the server or in the database,** never only in the UI. With Postgres or Supabase, row-level security is on for every table, with policies tested per role.
- **Multi-tenant apps:** every table has a tenant ID, every policy filters on it, and there is a test proving tenant A cannot read or write tenant B.
- **Secrets** live in environment variables or a secrets manager. None in the repository, none in client-side code. Service or admin keys are used only server-side.
- **Input** is validated and output is escaped. Queries are parameterized. File uploads are checked for type and size and stored privately with signed URLs.
- **Least privilege** for every API key, database role and third-party token.
- **Rate limiting** on login, public endpoints and anything that costs money per call (AI, SMS, email).
- **Audit log** for sensitive actions: who, what, when, before and after.
- **Dependencies:** lockfile committed, audit run in CI, no unmaintained packages for security-critical work.
- **AI features:** treat model output and any user or document content fed to a model as untrusted. The model proposes; code with permission checks commits.

## 4. Errors and logging

- **One error shape** across the app: code, safe user message, internal detail. Use cases return or throw typed errors; the presentation layer maps them to messages.
- **Never swallow an error.** No empty catch blocks. Either handle it meaningfully or let it reach the global handler.
- **Users see a clear, safe message** and a way forward. Stack traces and internals never reach the client.
- **Structured logs** with a request or correlation ID, user and tenant IDs, and the use case name. No passwords, tokens, or full personal data in logs.
- **Error tracking service** wired up from the first deploy, with alerts for new errors and for failed background jobs.
- **External calls** have timeouts, limited retries with backoff for safe operations, and a defined fallback.
- **Idempotency** for anything that must not happen twice: order submission, invoice creation, payment, outbound messages. Use an idempotency key or a unique constraint.

## 5. Data, backups and recovery

- **Schema changes only through versioned migrations** committed to the repository. No manual edits in production.
- **Constraints in the database:** foreign keys, not-null, unique, and check constraints for business invariants.
- **Financial or legal records are append-only or locked** once final. Corrections create a new revision.
- **Automated daily backups** with point-in-time recovery where the plan allows. File storage is included in the backup plan.
- **A restore has been tested** at least once, and the steps are written in the runbook.
- **State the recovery targets** in the architecture note: how much data loss and downtime is acceptable.

## 6. Deployment and environments

- **Three environments:** local, staging, production. Separate databases and keys for each.
- **Everything deploys from the repository** through an automated pipeline: lint, type check, tests, build, migrate, deploy.
- **Rollback is one step** and documented. Migrations are backward compatible with the previous app version.
- **Configuration through environment variables,** validated at startup so a missing value fails fast.
- **Health check and uptime monitor** on production.
- **A short runbook** in the repository: how to deploy, roll back, restore, rotate a key, and who to contact.

## 7. Code quality and tests

- Strict type checking on. No `any` or ignored type errors without a comment explaining why.
- Linter and formatter enforced in CI.
- **Tests where they pay:** domain rules and calculations (unit), each use case including its permission checks (integration), tenant isolation, and one end-to-end test per critical flow. Do not chase a coverage number.
- No dead code, commented-out blocks, placeholder functions, fake data in production paths, or TODOs without an owner.
- No duplicated logic: if the same rule appears twice, move it to the domain layer.
- Comments explain why, not what. Names carry the what.
- Small functions and files with one job each.
- Accessibility basics on every screen: labels, keyboard use, contrast, focus states. Loading, empty and error states exist for every data view.

## 8. Definition of Done

Report each line as pass, fail, or not applicable with the reason.

1. Architecture note exists and matches what was built
2. No business logic in the presentation layer; no direct external-service calls outside adapters
3. Every write goes through a use-case function with input validation and a permission check
4. Authorization enforced server-side; tenant isolation test passes (if multi-tenant)
5. No secrets in the repository or client bundle
6. Errors use the shared shape; no swallowed errors; error tracking receives a test error
7. Idempotency in place for must-not-repeat actions
8. Migrations committed; constraints in place; backups on; restore steps documented
9. CI passes: lint, types, tests, build
10. Staging deployed and the critical flow verified there by actually running it
11. Runbook updated
12. Deferred decisions listed

## What this skill deliberately leaves out

Microservices, Kubernetes, event buses, multi-region failover, and heavy frameworks. Add them only when a measured need appears, and record the reason in the architecture note.