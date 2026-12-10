# Architecture Note

One page, written before the first feature, as the production-app-blueprint requires. Status: **confirmed by the owner, 2026-11-20** (task 1.2). Detail lives in `build-spec.md`; reasons live in `decisions.md`.

## What the app does and who uses it

A distributor's clients order from a priced list; the distributor's office confirms, invoices and prints; a driver delivers and collects a signature. An AI app can run reports and make changes for the office through the same rules as the screens.

| Role | Works on | Can do |
|---|---|---|
| Client user (kitchen staff) | Phone | Order for the locations their membership lists (one, several, or all of their client's); see those locations' orders and invoices |
| Business admin (office) | Phone and desk | Orders, substitutions, invoices and corrections, printing, catalog, settings; reports and changes through an AI app |
| Driver | Phone | Deliveries and signatures (phase 3) |
| Platform owner (Stellara) | Desk | Create and manage businesses |

## Words used in the code

**The same words in conversation (owner, 2026-12-02):** business, client and location mean what they
mean here, also when talking and in plans. "Distributor" is fine as another name for a business.

| Word | Meaning | Not to be confused with |
|---|---|---|
| **Business** | A distributor using the platform: the tenant. Every table carries `business_id` | "Tenant" and "company" are not used in code |
| **Client** | An organization the business sells to. One client can have many locations | "Customer" is not used in code |
| **Location** | One delivery address of a client, with its own name, contacts and signers | A client |
| **Contact** | A person the business deals with at a location: orders, receives or pays. May be an approved signer | A user |
| **User** | Someone who can sign in. Belongs to a business as staff, or to a client's location | A contact, who may never sign in |
| **Use case** | One business action as one server function: `submitOrder`, `confirmOrder`, `voidInvoice` | A screen handler |
| **Tool** | A use case or report declared in the tool catalog, callable by screens, MCP and chat | |

## Tenancy and isolation

Multi-tenant in one Supabase project. Every table has `business_id`; row-level security is on for every table and checks the signed-in user's membership. Client users are further limited to the locations their membership lists: one, several, or all of their client's. A test proves business A cannot read or write business B, and a client user cannot see a location outside their membership. Each business's copy of the web app is served from its own domain; the app finds the business from the host name, and the database never trusts a business ID sent by the browser.

## Layers and where each lives

Dependencies point downward only.

| Layer | Lives in | Holds |
|---|---|---|
| Presentation | `src/features/<feature>/presentation`, `src/app` | Screens, components, form state. No business rules, no secrets, no direct writes |
| Application | `supabase/functions/_shared/use-cases` | One function per business action: validates input, checks permission, runs the transaction, writes the audit log |
| Domain | `supabase/functions/_shared/core` (imported in the browser as `@core`) | Types and pure rules: money, pricing, numbering, status changes. No I/O, no imports from other layers |
| Infrastructure | `src/features/<feature>/data` (reads and use-case calls), `supabase/functions/_shared/adapters`, `supabase/migrations` | Database access and adapters behind interfaces the app owns: email, print, speech, AI model, accounting |

**Every change to data runs on the server.** The browser reads through row-level security and writes only by calling a use case. The screens, the MCP server and the chat call the same use cases, so a rule is written once.

The domain layer sits inside `supabase/functions/_shared` because that is where Supabase documents shared function code and where the proof of concept already ran it; the browser imports the same files through an alias. Shared files under `_shared` running in deployed Edge Functions was proven in the proof of concept (`emailSender.ts`, `invoicePdf.ts`, `toolCatalog.ts`). Checked here: the browser imports the same file (`money.ts`) through the alias and its tests pass.

Changes made by an AI app, the chat or voice take two steps: prepare returns a plain summary and a confirmation that expires; confirm carries it out after the role is checked again.

**The assistant is its own feature,** `src/features/assistant`: the conversation, typed, spoken or as the admin chat. It returns structured results, such as a proposed draft order, a report with its filters, or a prepared change waiting for confirmation. `src/app` decides which office or ordering screen shows each one and hands it to that feature through its `index.ts`, so features still never import each other. A proposed order, for example, reaches the ordering feature's draft through `app`; the assistant never writes to another feature's store.

## Theming and white label

Every color, shadow, type size and motion is named once, in `src/assets/main.css`; screens use the names (`bg-well`, `text-muted`), never a color of their own. Lint and `src/app/__tests__/colors.spec.ts` enforce it (the prototype's own panel is the one exception).

- **Roles**, by job: `ground`, `chosen` (a card), `well`, `line`, `line-strong`, `card-line`, `ink`, `muted`, `faint`, `edge`, the business's `brand`, `secondary` and `bar`, and the states `waiting`, `ok`, `problem`, `new`, `by-office` with their tints.
- **Control colors**, one job each: `track`, `thumb`, `key`, `pill`, `tap`, `off`.
- **Fixed colors** that never follow a brand: `paper`, `scrim`, `knob`, `on-person`, the dark logo sample, Google's credit.

A theme fills the roles in. The appearances (light, dark, high contrast) are blocks in `main.css`. A business's brand reaches the page as `--business-*` variables from `src/shared/brand.ts`: its colors, and every grey tinted subtly toward its hue by `@core/neutrals` (light and dark; high contrast stays plain). The state colors never take a brand. A new look for the whole app is a new set of values in `main.css`, with no change to any screen.

## Product level or business level (owner, 2026-12-10)

The app is a product sold to any distributor; LAMO is its first business. Before any integration, account, key, template or workflow is set up, it is decided, and asked, whether it belongs to the product (Stellara's, one for all businesses) or to each business. What every business shares has one source of truth in this repository or Stellara's Votel agency account, with the business's details as blanks, and is pushed to each business's account: Votel by one snapshot, Meta templates by `scripts/meta-templates.ts`, the database by migrations. Each business owns its Meta portfolio, WhatsApp number and account, Votel sub-account, domain and data. Stellara's rule: `stellara-skills/stack/product-vs-business-level.md`.

## External services, and what happens when each is down

| Service | Used for | When it is down |
|---|---|---|
| Supabase (database, sign-in, files, functions) | Everything | The app cannot be used. A draft order stays on the device and is sent when service returns; Send can be retried without creating a second order |
| Votel hosting | Serving each business's copy of the web app | The app does not load. Already-installed copies still open and show the saved draft; nothing is lost |
| Votel email, through the `EmailSender` interface | Sign-in codes | New sign-ins wait; long sessions mean signed-in users are not affected. The sender can be swapped in one file |
| Printing (browser print in 1A; a print service later) | Invoices on paper | The invoice PDF is always stored first; printing is retried and never blocks confirming an order |
| AI model and speech (phase 1B) | Typed assistant, chat, voice pilot | Ordering by tapping and every screen keep working; the assistant says it is unavailable |
| n8n (phase 1B) | Sending the month's invoices | The office downloads the same file and sends it by hand |
| Accounting connector (later) | Copying invoices to accounting software | Nothing else is affected; the queue retries |

## Sensitive data and where it is stored

| Data | Stored | Protection |
|---|---|---|
| Client names, addresses, contacts, orders, invoices, prices | Postgres | Row-level security by business and location |
| Invoice PDFs, signatures, delivery photos | Supabase Storage, private, under `<business id>/` | Read only by members; opened through short-lived links |
| Secrets (service keys, email and AI keys) | Supabase secrets | Never in the repository or the browser. Only the publishable key is in the web app |
| Sign-in | Supabase Auth, emailed code, invite only | Sign-ups off; the same answer for a known and an unknown address |
| Who did what | `audit_log` | Written by every use case, including the AI app it came through |
| Real client files used to plan the build | `inputs/` on the builder's machine | Ignored by git; never committed, never in tests |

Recovery targets: daily backups kept seven days, so at most one day of data can be lost; a restore is rehearsed once before go-live and written in the runbook. Point-in-time recovery is not taken at the start.

## Deferred decisions

| Not built yet | Revisit when |
|---|---|
| Spoken ordering for clients | The voice pilot with the business's own users (1B) shows how well speech works |
| Typed order assistant, admin chat screen, voice pilot, automated monthly send | Phase 1A's exit checks pass (these are 1B) |
| Delivery screens, signatures on the phone, credits at the door, working without signal | Phase 3 |
| Passkeys | Before phase 3, after a spike proves an app-built step-up check per business domain |
| A print service that prints without a click | Phase 4, or sooner if clicking Print slows the office |
| Accounting connector adapters (QuickBooks Online, Desktop export) | Phase 2 and 6 |
| A dedicated Supabase project for one client | A client requires physical separation |
| Point-in-time recovery | A day's possible loss is no longer acceptable |
| Which system issues the pilot location's real invoices | Before the pilot week (open, owner) |
| Nuxt UI as the component library | Confirmed or replaced after the login screen is built with it (task 1.9) |
