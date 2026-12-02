# Settings and onboarding: plan

Status: approved by the owner 2026-11-26, with the decisions in section 6 settled.

## 1. The job (Impeccable `shape` brief)

- **Who and where.** The distributor's office or owner, and Stellara staff setting a business up for them. Mostly at a desk, once and carefully, often with documents open beside it. Small fixes later from a phone (add a chef, switch the printer, change a delivery time). Mode: **Operate**.
- **Outcome.** A new business goes from "created" to "ready to take orders" without anyone touching the database, and later changes any setting in one place. Success: LAMO's settings, done today by hand in SQL, are all made here; a second distributor is set up without Stellara writing SQL.
- **What is true only here.** Every setting is also a tool: an AI agent can set a business up by conversation ("invoices start at 1500, deliveries Monday to Saturday"), and the same rules accept or refuse it. White label: the business sees its own colors while choosing them.
- **Desk-first exception.** Designed for a desk, still fully usable on a phone (one column, no hover, 44-point targets). Recorded as an exception to "mobile first, every screen".
- **Anti-goals.** No wizard that traps the person; no wall of fields; no setting shown that does not apply; nothing about money saved without saying what will change; no logo in the top bar (DESIGN.md).

## 2. Scope

**Now (go live):** Business, Brand, Invoices, Deliveries, Users, Printers, and the setup checklist.
**Next:** Signing options, Clients see (history), Driver switches, credits, accountant, per-client and per-location overrides on the client and location pages. Added 2026-12-02 (owner): business switches for whole channels (email, push, text, WhatsApp; in-app always on) and "Who sees what": history step types per audience (office, customer, driver), with location overrides for customers. See `notifications-plan.md`, "Update 2026-12-02".
**Stellara only, now as a tool, later a screen:** create a business and invite its first office user.

## 3. Layout and behaviour

- **Route:** `/office/settings` and `/office/settings/:section`. Reached from the profile menu's Settings, which today opens the personal settings dialog: that dialog keeps the person's own settings (language, appearance, text size) and gains a "Business settings" link for the office.
- **Desk:** inside the office frame, two panes. Left (18 to 20rem): the setup card while setup is unfinished, then the sections as a list, each with its name, a one-line summary of its current state ("Invoices · Next 1500 · No wait"), and a small amber "Needed" when it blocks going live. Right: the open section, one column up to about 44rem, never stretched.
- **Phone:** the list, then a section pushes in (depth 1; the shared screen motion). Back returns to the list with that section chosen (`ui-chosen-card`).
- **The setup card ("Set up · 4 of 6"):** a quiet card with a thin progress bar and the next thing to do as one link ("Next: set the first invoice number"). It goes away for good once everything required is done, with one "Ready to take orders" notice.
- **Inside a section:** groups under quiet headings, each a card of rows (label left, value or control right; on a phone the control drops under the label). A one-line hint only where a setting is not obvious.
- **One setting opens others:** its follow-ups appear directly under it, indented, in the same card, with the list's small motion; a hidden follow-up keeps its value and never counts as missing.
- **Saving:** switches and choices save on their own and say "Saved" quietly beside the row (Undo where it matters). Settings about money or numbering (next invoice number, numbering style, PACA wording) have their own Save that first shows the change: "Next invoice will be 1500. Save?"
- **Inherited values** (next phase, on client and location pages): "Uses the business setting (On) · Change for this location", and "Use the business setting" to go back.

**Sections now:**

| Section | Holds | Needed to go live |
|---|---|---|
| Business | Name, address, phone, email, time zone, document language | Name, address, phone, email |
| Brand | Logo, wordmark, app icon; primary color and bar color, with a live preview (bar, button, chosen row, invoice header) and the contrast check that darkens text automatically and warns when a color cannot reach it | Nothing (Stellara's look until set) |
| Invoices | Numbering (shared or per client, and its starting numbers or prefixes), wait before invoicing, PACA trust wording, copy labels, columns, correction method | The first invoice number (or each client's prefix and number) |
| Deliveries | Delivery days, times offered (today's Delivery times screen moves here), order cutoff | At least one delivery day |
| Users | Office users and drivers: name, email, phone, role; invite, change role, remove. Chefs are added on their client's page (next phase) | At least one office user (always true once someone is in) |
| Printers | Printers by name and email address, which is the default, print automatically on or off, a test print | Nothing (printing is optional) |

## 4. The settings module (`codebase-design`)

One **deep module** in `supabase/functions/_shared/core/settings.ts`, read by the screens, the server and the agent tools alike.

**Interface (all a caller learns):**
- `settingSpecs`: the registry. Each setting has a key (`invoices.firstNumber`), its section, a value schema, its default, `shownWhen` (another setting's value that opens it), the levels that may set it (`business`, `client`, `location`), who may change it (`admin`, `platform`), whether it is `risky` (asks before saving), and whether it is required to go live (possibly only when shown).
- `resolve(values, scope)`: the value in force for a business, or a client, or a location, walking location → client → business → default.
- `sectionState(values)`: for each section, which settings show, which are missing, and the one-line summary; the setup card is the sum of these.
- `planChange(values, change, actor)`: checks a proposed change (schema, permission, level, that it applies) and returns what will change and what it opens or hides, or the refusal. The screen uses it for the "Save?" preview; an agent uses it to propose before committing; the server uses it before writing.

Everything else (how keys map to columns, which table holds what) is behind the server adapter. Adding a setting is one registry entry, one column or json field, and its translations; no screen code beyond its control type.

**Server:** two use cases, `readSettings(scope)` and `changeSettings(change)`, each checking permission, running `planChange`, writing in one transaction, and recording an audit entry (before and after). Users and printers are lists, so they get their own use cases: `inviteMember`, `changeMember`, `removeMember`, `savePrinter`, `removePrinter`, `testPrint`. Inviting creates the sign-in with Supabase's admin API on the server and emails the code invitation; nobody creates users by hand again.

**Agent tools (MCP):** `get_settings(section?)`, `propose_settings_change(changes)` (returns the plan), `apply_settings_change(planId)` after the person confirms, `invite_member`, `list_members`. AI proposes, code commits.

**Tests first (`tdd`):** resolve across the three levels; a follow-up hidden then shown keeps its value; required only when shown; the setup count; `planChange` refusals (wrong role, wrong level, bad value, risky without confirmation).

## 5. Database changes (one migration, shown before applying)

- `businesses`: `onboarded_at` (set once setup is first complete; the setup card reads it).
- `branding` json gains `logoPath`, `wordmarkPath`, `iconPath`; a public `brand` storage bucket (logos are shown on the sign-in page before anyone signs in), written only by the server.
- `business_settings.invoice_options` gains `pacaNotice` (text, empty means none).
- `business_settings.order_cutoff` stays on `businesses` (already there).
- Member invites: no new table; `memberships` plus Supabase sign-ins, through the server.
- Audit: settings changes use the existing `audit_log`.

## 6. Decisions (owner, 2026-11-26)

1. **The app icon is in scope now,** with the app made installable: a web manifest per business (its name, colors and icon) and an "Install app" item in the profile menu (the browser's own install where it offers one; on iPhone, the two steps through Share, shown in pictures).
2. **The setup card guides and does not block.** Nothing stops orders except what already does (no first invoice number means nothing can be invoiced).
3. **Creating a business is a tool for Stellara for now** (create it and invite its first office user through Claude); a screen after the first resale.

## 7. Order of work

1. Settings module and its tests (core), then the migration (shown first).
2. The settings frame (routes, two panes, the section list, the setup card) on the demo data.
3. Business, Deliveries (moving Delivery times in), Invoices, then Printers, then Users (with invites), then Brand (uploads, preview, contrast), then the installable app (manifest per business, icon, Install app in the menu).
4. Agent tools.
5. Checks: lint, types, tests; Playwright at 1280 and 390 in English and Spanish, all three appearances; break-ui (long Spanish names, 40 users, no printer).
