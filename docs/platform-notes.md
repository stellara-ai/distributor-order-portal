# Platform notes

Facts checked against vendor documentation on 2026-11-15. Re-check before relying on any of them; vendors change limits and prices. Votel notes are in `docs/votel/`.

## Supabase

**What it hosts**

- Database, logins, file storage and backend code (Edge Functions).
- It does not host the web app. Edge Functions are for APIs; HTML responses are rewritten to plain text unless a custom domain is used, and Supabase says it does not intend to be a website host.

**Keys**

- Publishable key (legacy name: anon key): safe in the browser when row-level security is on.
- Secret key (legacy name: service_role key): bypasses row-level security. Edge Functions and servers only. Never in a browser, a shipped app or source control.
- Third-party secrets for Edge Functions are set as Supabase secrets.

**Sign-in email**

- The built-in email service only delivers to addresses of the Supabase organization's team members, with a low hourly cap. Real users cannot sign in until custom sending is set up.
- Two ways to send properly: custom SMTP, or the Send Email auth hook, which hands the one-time code to an Edge Function to send through any provider.
- This app uses the hook with Votel behind an `EmailSender` interface.

**Passkeys**

- Supported but labeled experimental; the API may change. Requires explicit opt-in in the client.
- A passkey is bound to the domain it was registered on. Changing that domain invalidates every existing passkey.
- Registering a passkey requires an existing confirmed user, so emailed-code sign-in stays as the first step and the fallback.
- One passkey domain per project: Supabase Auth takes a single relying-party ID (`RP_ID`) for passkeys, plus a list of allowed origins. A multi-tenant app whose tenants each use their own registrable domain cannot use Supabase's built-in passkey sign-in for all of them from one project. Options: keep every tenant under one domain family, give a tenant its own project, or build passkeys as an app-level step-up check per domain. (Source: Supabase Auth source, `WebAuthnConfiguration` and `PasskeyConfiguration` in `configuration.go`, read 2026-11-19. Documented, not tested.)

**New tables: grant and policy (verified 2026-12-04)**

- If a migration revokes the default rights on new tables (`alter default privileges ... revoke all on tables from anon, authenticated`), row-level security alone is not enough: each new table also needs `grant select on <table> to authenticated`. Without it every read fails with `permission denied for table` (42501), before any policy is looked at.
- A policy runs as the signed-in person, so every function it calls must be executable by `authenticated`. A helper kept for the server (granted only to `service_role`) makes every read fail with `permission denied for function`. Give policies their own small security-definer helper that reads `auth.uid()` itself, granted to `authenticated`.
- Both faults pass a test that runs as the service role. Each table's database test must read as a signed-in person (set `request.jwt.claims`, then `set local role authenticated`) and check what that person sees, plus `has_table_privilege` for the grants.
- Source: two tables shipped to a staging project without either, found when their database test was rewritten to read as a person. Run with `npx supabase db query --remote --yes -f <test>.sql`; the CLI refuses any statement that is not `--read-only` without `--yes`.

**Edge Function limits**

- TypeScript on Deno. Meant for short requests.
- Libraries that need multithreading (for example image processing with `sharp`) are not supported. PDF generation needs a pure-JavaScript library; test early.
- Outgoing connections on ports 25 and 587 are blocked.

**Pricing**

- Free: 500 MB database, 1 GB files; project paused after one week of inactivity; no backups.
- Pro: $25 a month. 8 GB database disk, 100 GB files, 100,000 monthly active users, 2 million function invocations, daily backups kept 7 days.
- Point-in-time recovery: $100 a month add-on. Not taken at the start.

## QuickBooks Online (Intuit)

- OAuth 2.0. Access tokens last one hour. Refresh tokens have a rolling 100-day expiry; unused for 100 days means the business must reconnect.
- Intuit App Partner Program, Builder tier: free. Calls that create or update records are unmetered. Read calls are capped at 500,000 a month and blocked beyond that.
- Not yet checked: whether Intuit requires an app review before production use.

## Front-end hosting

- Cloudflare Pages free tier allows commercial use; reported limits include 500 builds a month.
- Vercel's free plan does not allow commercial use.
- Votel hosting is being tested; see `docs/votel/websites-apps.md`.

## Other services

- Speech-to-text (OpenAI): about $0.003 to $0.006 per minute of audio for file transcription. The current transcription model accepts keyword hints and more than one language hint.
- PrintNode: Essential plan $9 a month for 5,000 prints and three computers; an integrator plan at $60 a month covers 20 sub-accounts. Figures from third-party listings.

## Front-end deployment basics

- The build produces a `dist` folder of static files. That, not the source, is what a host serves.
- Values with a `VITE_` prefix are copied into the built files and are public. Anything that would cause harm in a stranger's hands must never have a `VITE_` name.
- History-mode routing needs the host to answer unknown paths with `index.html`. Without that, opening or refreshing a deep link returns not-found.

## Swiping between pages on a phone

- Verified 2026-11-28 by trying both side by side on a phone, with a page that renders heavy content (a full order) on each page. A JavaScript carousel that moves the pages itself, frame by frame, stutters whenever the app does other work during a turn (drawing the next page, live data arriving): trimming that work helps but does not cure it. The browser's own scrolling with CSS scroll-snap (`scroll-snap-type: x mandatory`, a page per snap, `scroll-snap-stop: always`) stays smooth however busy the page is, because the phone's scrolling engine moves the pages, separately from the app's code, and feels native. Rejected: the carousel library. Kept: native scroll-snap with no library.
- With scroll-snap, the app learns which page it landed on only once scrolling ends (`scrollend`, with a short quiet-time fallback where a browser lacks it). Anything that acts on "the page on screen" (a money action such as Invoice) must wait while pages move, or it can act on the page just left.

## Designing with Figma

- Verified 2026-12-05. Figma's MCP server edits a file only for an account with an edit seat. With a View seat it refused every edit, even to a file the same connection had just created. Reading files and taking screenshots still worked.
- Figma's variable import takes DTCG JSON files, one file per mode. A zip of the same files is refused as "unsupported file format".
- Capturing a running page into Figma ("code to canvas") injects a script. A page whose Content-Security-Policy allows only `script-src 'self'` blocks it, so the policy has to be lifted on the dev server for the capture.
- Figma Make can build a change on its own branch of a GitHub repository through the Figma GitHub app. It once returned a 403 while the organization's installation of the app was active, had access to every repository and had write access to contents. The fix was on Figma's side, not GitHub's.

## Testing on a phone

- Verified 2026-12-05. Over plain `http` to the computer's local address, a phone's browser treats the page as insecure and has no `crypto.randomUUID()`. An app that calls it fails to start. For a phone check, use an HTTPS deployment (staging) or serve locally over HTTPS.

