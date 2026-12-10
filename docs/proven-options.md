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
| Several domains on one site or app | A second subdomain on the same site | Proven | Two subdomains served the same build over HTTPS with sign-in working on both, 2026-11-15 and 2026-11-16 |
| Custom root domain on a Votel Website | Root domain plus `www`, moved from another host | Proven | A business's root domain moved from another site builder to a Votel Website: A record for `@`, CNAME for `www`, old `www` A record removed; certificate issued automatically, `www` and `http` redirect to the root over HTTPS, 2026-11-19 |
| Automated deploy | GitHub Action uploads `dist` on push | Open | Not attempted |
| Alternative host | Cloudflare Pages free tier | Documented | Allows commercial use; fallback if Votel fails a check |

## Login, secrets and data security

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Sign-in | Invite-only, emailed one-time code | Proven | Sign-ups off plus `shouldCreateUser: false`: an uninvited address gets no account and no code, and the form gives the same answer for any address; refresh keeps the session, 2026-11-16 |
| Passkeys | Supabase passkeys | Documented | Experimental per Supabase; bound to one domain |
| Browser key | Supabase publishable key only | Documented | Safe with row-level security on |
| Secrets | Supabase secrets, read only by Edge Functions | Proven | An Edge Function reported a secret as set without revealing it, refused signed-out callers, and the value was absent from the build output, 2026-11-16 |
| Secrets in the hosting platform | Votel "Secret" variables | Rejected for apps with a Supabase backend | Splits the backend across two platforms |
| Tenant isolation | Tenant ID on every table plus row-level security against a memberships table | Proven | Two businesses and a user with no membership: each saw only its own rows, files, stored PDFs and signatures, also through an MCP server; signed-out callers refused, 2026-11-17 and 2026-11-19. With default rights revoked, each new table needs its own `grant select` and policies may call only helpers granted to `authenticated`; test as a signed-in person (platform notes, 2026-12-04) |
| Private files per tenant | Storage folders named by tenant id, policies on membership | Proven | Logos, PDFs and signatures readable only by members; users may add signature files to their own tenant's folder and never replace or delete them, 2026-11-17 and 2026-11-19 |
| Session length | Supabase defaults: one-hour token renewed automatically | Documented | Time limits and inactivity timeouts need the Pro plan |

## Email

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Sign-in email | Supabase Send Email hook to an Edge Function | Proven | Hook signature verified, unsigned requests rejected, codes delivered to people outside the Supabase team, 2026-11-15. Repeated in a product project: a real sign-in, unsigned and forged requests refused, 2026-11-25 |
| Sender | Votel `POST /api/emails/send` with a template | Rejected for app email | Variables fill only in an unchanged built-in template, nested as it expects; a custom or edited template comes out blank, 2026-11-15 and 2026-12-03 |
| Sender | A Votel workflow: webhook trigger plus one email step whose `to`, `subject`, `body` and attachment link come from the payload, the app writing the whole email | Proven, production use Chosen pending | A sign-in code, a Votel-written notice with a linked button, an app-written notice with a table and button, and the same with a PDF attached, all arrived formatted within a minute and were logged, 2026-12-03. Links pass through the agency's click-tracking host first |
| Per-person values in Votel | A global variable or contact field for a one-time value | Rejected | A global variable is one value for the account (concurrent sends overwrite it); a contact field stores the value on the contact and needs a second call |
| Sender | Votel `POST /api/messaging/send`: `sender_type` `email`, `sender_identifier` the sending address's channel id, `message_type` `otp` or `transactional`, the built HTML in `message_data.content` (and `html_content`) | Proven | Votel support named it the production route for transactional email ($0.002 each), 2026-12-04. A sign-in code sent this way arrived the same minute from the business's own address, to a contact unsubscribed from marketing email, and appears in the message log as delivered (provider Mailgun), 2026-12-04. `html_content` alone is ignored: the first send arrived as bare text until the HTML went in `content`. An invoice printed to a test inbox arrived with its PDF attached by signed link and opened, 2026-12-04. Links in the email are rewritten through Votel's click tracking host; a Click Tracking custom domain does not change them (tried 2026-12-04) |
| Sender | Votel `POST /api/emails/test` with the whole email as raw content, behind an `EmailSender` interface | Proven, production support Open | Codes arrived, including for contacts who unsubscribed from marketing, 2026-11-15 and 2026-11-16. A client's sub-account, with its own key, its own domain and a $0 wallet on a free plan, delivered codes through the agency's app address, one in about 7 seconds, 2026-11-25. Votel support said it is for testing, not production (2026-12-04): kept as the last fallback; sends leave no trace in Votel's log |
| Email attachments through Votel | `attachments` on `POST /api/emails/test`, each a link to a PDF that soon ends, with its file name | Proven | A PDF in a private bucket, by a signed link, arrived attached under its own file name, 2026-11-25. Sent with the keys `url`, `filename`, `name` and `content_type`; which ones Votel reads was not separated |
| Work on a schedule | `pg_cron` and `pg_net` in the database call an Edge Function every minute, with a secret the database makes in Vault and the function checks through a database function | Proven | It issued an invoice, kept its PDF and emailed it with no app open, 2026-11-25. Nobody types or sees the secret |
| Drawing a PDF in an Edge Function | `@pdfme/pdf-lib` from esm.sh, mapped in the function's `deno.json` | Proven | Short invoices drawn, stored and emailed; a whole call took 2.7 s, 2026-11-25. A long document was not timed |

## WhatsApp

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Messages the business starts | An approved Utility template sent through Votel `POST /api/messaging/send` (`sender_type: whatsapp`, `template_name`, `template_language`, `template_params`) from an Edge Function | Proven | Arrived on a phone that had never written to the business, showing the template's words and not the `content` field's, 2026-12-03. The first send, minutes after the template's approval and the payment method's, never arrived though Votel said "sent" |
| A link button into the app | A URL button whose blank (the page's path and query) is the last entry of `template_params` | Proven | A template sent when a step was taken in the app arrived, and its button opened that page, 2026-12-09 |
| Replies inside 24 hours | Typed in Votel's inbox | Proven | Arrived from the business's name, 2026-12-02 |
| Templates from a workflow | Any Votel workflow step | Rejected | No step sends a template, 2026-12-03 |
| Our own Meta app (Cloud API) | Server sends through Meta directly | Documented | Not needed while Votel sends templates |

## Texts (SMS)

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Registration | The business's own number in its own Votel sub-account, under its own 10DLC brand and campaign; then, in Votel's Settings, Phone, the number switched from SMS disabled to the approved campaign | Proven | Brand and campaign approved, but the number sent nothing ("no plan") until it was assigned to the campaign by hand, 2026-12-09 |
| Sender | Votel `POST /api/messaging/send`: `sender_type: sms`, `sender_identifier` the number's SMS channel id, `message_type: notification`, `message_data` `recipient` (E.164), `content`, `sender` (the number) | Proven | A notice sent by the app's worker arrived from the business's number, 2026-12-09. Votel answers 200 with `success`, `message_id`, `status` (`queued`), `error_message` and more; a 200 is not proof of sending, so read `status` and `error_message`. Texts sent this way do not appear on the contact's timeline in Votel, unlike texts sent from Votel's own screen |
| First text to a new phone | Ask people to save the business's number as a contact | Proven | The first texts from a new number were blocked by the receiving phone ("service not available"); they arrived once the person saved the number as a contact, 2026-12-09 |

## Documents, AI and devices

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Server-built PDF | Pure-JavaScript PDF library in an Edge Function | Proven | Branded, multi-page, two labelled copies: 0.08-0.19 s of processing against a 2 s limit, 16-20 MB of 256 MB, 2026-11-17 |
| PDF library import | `@pdfme/pdf-lib` from esm.sh | Proven | The same library from `npm:` failed to boot on the Edge Runtime (a CommonJS dependency's exports not detected); esm.sh fixed it, 2026-11-17 |
| AI agents acting as a user | MCP server in an Edge Function, sign-in through Supabase Auth's OAuth 2.1 server with dynamic client registration and an approval page in the app | Proven | An outside AI app signed in as three different users and saw only each user's data; unsigned callers got the sign-in discovery header, 2026-11-17 |
| Tool list for AI | One tool catalog in code; the MCP tool list generated from it | Proven | The AI app saw exactly the catalog's tools, 2026-11-17 |
| Approval page address for outside apps | One shared address (Supabase has one Site URL per project) | Chosen | Per-business approval addresses are not possible on one project |
| Signatures on a phone | Canvas signature pad in the web app, uploaded by the user's device under access rules | Proven | Signed on an iPhone over the local network, uploaded, saved and printed on the PDF, 2026-11-19. Plain `http` pages lack `crypto.randomUUID()`; use `crypto.getRandomValues()` |
| Multi-step saves | One `security definer` database function that checks membership itself and writes everything in one transaction | Proven | Delivery, lines, optional credit and alerts saved together; signed-out callers refused, 2026-11-19 |
| Printing | Email the PDF to the printer's own email address (Epson Connect, Brother) | Proven | Both printers printed the invoice PDF emailed from two accounts, 2026-11-17 and 2026-11-18. Sending a PDF from the app through Votel reached an inbox with its attachment, and a printer's address accepted one, 2026-11-25; whether that printed is not confirmed |
| Printing | Print service app on a computer beside the printer | Documented | For printers without email print |
| Supabase plan for production | Pro | Chosen | Free projects pause after about a week of low activity; Pro adds backups and session controls. Quotas are not the constraint at a small distributor's volume |

## Design and theming

| Area | Option | Status | Evidence or reason |
|---|---|---|---|
| Looks (themes) | One W3C DTCG token file per look and appearance (light in full; dark and high contrast only what differs), built into CSS variables at build time; contrast tests loop over every look found | Proven | Seven looks from two sources (written by hand and by Figma Make) restyled every screen in light, dark and high contrast with no screen changes. Each look ran the same contrast tests, 2026-12-05 |
| Brand on top of a look | Each value as `var(--business-x, var(--look-x))` | Proven | A business's colors, greys, corners and font overrode every look without breaking one, 2026-12-05 |
| What carries a business's look | Brand settings (colors, greys, corners, font, and the glass and depth to come), not a menu of looks | Chosen | Once a business sets its main color, looks differ mainly in greys, corners, font and shadows, which the settings already cover. A future look can be a saved set of those settings |
| New color schemes | Re-tint the greys at the same OKLCH lightness | Proven | New schemes passed the contrast tests at the first run, after two small fixes, 2026-12-05 |
| Fonts | Offer a font only after checking it at 320 px wide, at the largest text size and in Spanish; counters, phone numbers and times never wrap | Chosen | A wider font split "1 / 3" onto two lines, and a serif wrapped Spanish labels on a phone, 2026-12-05 |
| Picker of looks | A list of look names that a test checks against the look folders | Documented | Figma Make's picker took about 50 lines plus translations. The test stops a look from being listed without its files, or shipped without being listed |
| Agent edits a Figma file | Figma's MCP server with a View seat | Rejected | Every edit refused, 2026-12-05. Needs an edit seat |
| Feature built by Figma Make | Figma Make works on its own GitHub branch; the branch is pulled, tested and compared before anything merges | Proven | A theme switcher was pulled, run and shipped to staging for a phone check, then set aside, 2026-12-05 |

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

Last updated: 2026-12-05 (evidence from the proof of concept: Proof of concept (`stellara-ai/hosting-test-weather`, tag `poc-complete`))
