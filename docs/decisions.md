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
