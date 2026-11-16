# Hosting and platform test

A throwaway app used to prove the hosting, login, secrets and email setup before the product is built. Covers roadmap phase 0 and build-plan task 0.7.

- Test repo: `stellara-ai/hosting-test-weather` (private)
- Stack: Vue 3, TypeScript, Vite, Vue Router (history mode), Pinia, Tailwind CSS
- Test address: `weather-test.stellarasystems.com`

## Stage one: hosting

A weather lookup with three routes (`/`, `/saved`, `/city/:name`), a Pinia store for saved cities and the unit preference, a keyless weather service, and one public build-time variable. No database, no login, no secrets.

Checks:

- [x] Home page loads on a phone at the custom subdomain
- [x] Opening `/city/miami` directly works
- [x] Refreshing `/city/miami` works
- [x] The build-time label shows in the footer
- [x] The custom subdomain works over HTTPS
- [ ] A second subdomain pointing at the same site or app works

Status on 2026-11-15: built and published by Votel's assistant as a Web App. Five of six checks passed, as reported by the owner on a phone. The build-time label needed the variable set as a Public environment variable in Votel, followed by a rebuild. The second-subdomain check has not been run.

## Stage two: Supabase login, secrets, data security and email

Added to the same app after stage one passes. Uses a free Supabase project.

Builds:

- Sign-in by emailed one-time code, session kept across refresh, sign-out
- A guarded `/account` route and a Pinia auth store
- Edge Function `secret-check`: signed-in callers only; reads `TEST_SECRET`; returns only whether it was found and its length
- A `notes` table with row-level security so users see only their own rows
- Sign-in email through Votel: an `EmailSender` interface, a Votel adapter calling `POST /api/emails/send`, and a `send-email` Edge Function for Supabase's Send Email hook that verifies the hook signature

Checks:

- [ ] Sign in, refresh, still signed in; sign out works
- [ ] `secret-check` returns found when signed in and is refused when signed out
- [ ] A second user cannot see the first user's notes
- [ ] The secret's value does not appear anywhere in the build output
- [ ] A code arrives at an address that is not a Supabase team member
- [ ] Arrival time measured on five attempts
- [ ] A code arrives at an address that is not a Votel contact
- [ ] A code arrives for a Votel contact who unsubscribed from marketing email
- [ ] A wrong Votel API key gives a clear failure and a log entry with no secrets
- [ ] A request to `send-email` without a valid hook signature is rejected

## How to read the results

- Deep links and the second subdomain pass: Votel hosting is viable for the product.
- Deep links fail: use Cloudflare Pages, or a host with a fallback rule, for the front end.
- Codes arrive within about ten seconds, including to the unsubscribed contact: Votel is fine for sign-in email.
- The unsubscribed contact gets nothing: use a transactional email service for sign-in codes and keep Votel for everything else.

Record each result in `docs/decisions.md` and update `docs/votel/` where a result settles an UNVERIFIED item.
