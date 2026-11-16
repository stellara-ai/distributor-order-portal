# Proven options

The reference to start from when building a new app on this stack. One row per decision area, with how far each choice has been proven. This file is the seed for the reusable starting point that will move to `stellara-ai/stellara-skills`.

Keep it general. Details that belong to one product or client go in that product's spec.

## Status meanings

| Status | Meaning |
|---|---|
| **Proven** | Tested on a real deployment, with the result recorded |
| **Documented** | Confirmed in the vendor's current documentation, not yet tested by us |
| **Chosen** | Decided for good reasons, neither tested nor confirmed in docs yet |
| **Rejected** | Tried or evaluated and ruled out; the reason is the lesson |
| **Open** | Not decided |

Promote a row only when the evidence exists, and name the evidence. Never mark something Proven from a vendor's or an assistant's claim alone.

## Stack

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Language | TypeScript, strict, front end and backend | Chosen | One language, shared types |
| Front-end framework | Vue 3, Vue Router, Pinia, Tailwind CSS, Vite | Chosen | Owner can review Vue code; test app built and deployed with it |
| Front-end framework | React | Rejected | Larger ecosystem, but the owner would be learning it during a production build |
| Backend | Supabase: Postgres, Auth, Storage, Edge Functions | Chosen | Per-user data security in the database; low fixed cost |
| Core logic | In the app's own functions | Chosen | Versioned, testable, the same for every tenant |
| Core logic | In n8n workflows | Rejected | Hard to version and test per tenant; kept for one-off integrations only |
| Database | Votel's built-in database | Rejected | Would make the CRM the system of record for relational business data |

## Hosting and deployment

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Static hosting on Votel | Vue build served on a custom subdomain over HTTPS | Proven | Test app live on a subdomain, 2026-11-15 |
| Deep links | History-mode routes opened directly and refreshed | Proven | `/city/<name>` on the test app loaded directly and after refresh on a phone, 2026-11-15 |
| What is deployed | Only the `dist` build output; source stays in GitHub | Proven | Test app was built from the repo and served as static files |
| Votel Web App import | Assistant clones, builds and publishes a repo | Proven | Worked for the test app; the whole test session used 11.6 agent credits and one rebuild 2.4, drawn from prepaid credits (about $2.90 and $0.60 at the listed $0.25 overage rate); needs repo access through the GitHub connection or a public repo |
| Votel Website upload | Upload already-built files, purge cache | Documented | Described in Votel docs; preferred for products, not yet run |
| Votel GitHub sync on a product repo | Platform commits the workspace to the repo | Rejected | Automatic commits would bypass tests and review |
| Public build-time variables on Votel | "Public" environment variable with a `VITE_` name, then rebuild | Proven | Footer label appeared on the test app after the variable was set as Public and the app rebuilt, 2026-11-15. Set as "Secret" it did not appear: secrets are server only |
| Several domains on one site or app | Each tenant on its own subdomain or domain | Open | Second subdomain not yet tested |
| Automated deploy | GitHub Action uploads `dist` on push | Open | Not attempted |
| Alternative host | Cloudflare Pages free tier | Documented | Allows commercial use; fallback if Votel fails a check |

## Login, secrets and data security

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Sign-in | Invite-only, emailed one-time code, long session | Chosen | Simple for non-technical users; no passwords to reset |
| Passkeys | Supabase passkeys | Documented | Experimental per Supabase; bound to one domain |
| Browser key | Supabase publishable key only | Documented | Safe with row-level security on |
| Secrets | Supabase secrets, read only by Edge Functions | Documented | Stage two of the test will prove it |
| Secrets in the hosting platform | Votel "Secret" variables | Rejected for apps with a Supabase backend | Splits the backend across two platforms |
| Tenant isolation | Tenant ID on every table plus row-level security | Chosen | Stage two tests a single-user version of this |

## Email

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Sign-in email | Supabase Send Email hook to an Edge Function | Documented | Required because built-in email reaches team members only |
| Sender | Votel `POST /api/emails/send` behind an `EmailSender` interface | Documented | Endpoint and fields confirmed in the API reference |
| Votel for sign-in codes | Speed, and delivery to unsubscribed contacts | Open | Stage two measures both |

## Process

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Phases | Gated by exit checks that can be run, not by dates | Chosen | Guards against scope creep |
| Repo instructions | `CLAUDE.md` plus a blueprint skill with a Definition of Done | Chosen | In use |
| Documentation lookup | Fetch current docs (Context7) before coding against a library | Chosen | Caught several outdated assumptions on day one |
| Proving ground | A throwaway test app before the product | Proven | Settled hosting questions in one evening without touching product code |
| Platform self-reports | Treat a platform assistant's claims as unverified until tested | Proven | Help docs and the assistant disagreed about the GitHub connection; the screen settled it |

## How to use this for a new app

1. Start from the Proven rows without re-testing them, unless the vendor has changed something since the date shown.
2. Treat Documented and Chosen rows as the plan, and schedule a test for any that the new app depends on.
3. Read the Rejected rows before proposing an alternative.
4. Resolve the Open rows that matter to the new app first.

Last updated: 2026-11-15
