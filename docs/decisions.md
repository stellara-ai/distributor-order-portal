# Decision Log

One dated line per decision, with the reason. Newest at the bottom.

| Date | Decision | Reason |
|---|---|---|
| 2026-11-15 | Separate app with its own Supabase database; not built inside Votel | Orders and invoices need relational data, per-location security and one source of truth |
| 2026-11-15 | Invoicing in the app; QuickBooks optional through a connector | Client uses QuickBooks Desktop for invoicing only and does not want QuickBooks Online's cost |
| 2026-11-15 | Multi-tenant from day one: business → client → location → user | Product is to be resold to other distributors |
| 2026-11-15 | Paper stays the official delivery record; electronic signature is a per-client toggle, off by default | Hospitals do not currently accept electronic signatures |
| 2026-11-15 | Signature capture built into the app | In-person signing on the driver's phone with the item checklist on one screen |
| 2026-11-15 | Votel sync is one-way, app to Votel | Avoid two sources of truth |
| 2026-11-15 | Core logic in the app, not n8n | Versioned, testable and identical for every business |
| 2026-11-15 | TypeScript throughout, backend in Supabase Edge Functions | One language, shared types, no extra hosting |
| 2026-11-15 | Login invite-only by emailed code with long sessions; passkeys later | Simple for kitchen staff; Supabase passkey support is still experimental |
| 2026-11-15 | One app domain owned by Stellara, businesses on subdomains | Passkeys are tied to the domain; product stays portable |
| 2026-11-15 | Spanish and English from the first screen, via translation files | First users need Spanish; retrofitting is expensive |
| 2026-11-15 | Client order assistant (typed or spoken) in phase 1; alias table checked before AI | Typed input is the fallback if speech recognition struggles with accents |
| 2026-11-15 | Admin chat in phase 1, read-only | Wanted as a first feature; read-only avoids approval flows for now |
| 2026-11-15 | Promotions deferred; pricing function and adjustments table built now | Leave room without building the feature |
| 2026-11-15 | Invoices never show discount lines or wording unless a discount applied | Client requirement |
| 2026-11-15 | Phases gated by exit checks, not dates | Owner's preference; guards against scope creep |
| 2026-11-15 | Front end in Vue 3 (Vue Router, Pinia, Tailwind CSS) instead of React | Owner is experienced in Vue and can review the code; no handoff to outside developers planned |
| 2026-11-15 | In Votel, the app is hosted as a Website (static files), not a Votel Web App | Supabase is the backend; a Votel Web App would add a second backend and database |
| 2026-11-15 | Testing uses subdomains of stellarasystems.com (first one: weather-test.stellarasystems.com), hosted as a new Votel Website in the agency account | Domain is already connected in Votel with verified SSL; a new subdomain cannot disturb the live sites |
| 2026-11-15 | Test sign-in email is sent from support@stellarasystems.com through Votel's send API, with the sender set explicitly on the template | The agency account's default sender is a stellaralegal.com address, which would put the wrong brand on sign-in codes |
| 2026-11-15 | OPEN: production app domain. Owner now intends each client to use its own domain later. This conflicts with the earlier decision of one Stellara-owned app domain with businesses on subdomains. Resolve in task 0.6 before any user enrolls | Client-owned domains affect passkeys, Supabase redirect settings and what happens if a client leaves |
| 2026-11-15 | Domain direction: testing runs under stellarasystems.com subdomains; in production each client's app is reached on the client's own domain. Mechanism not yet chosen: (a) attach each client domain to the one shared site, or (b) copy the web app into each client's Votel sub-account. Recommended (a); to be proven in the hosting test before deciding | Owner wants the app to appear under each client's brand; (a) keeps one deployment and one version for all clients |
