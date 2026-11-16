# Votel: websites, web apps and hosting

## Purpose

How Votel can host this app's front end, and what was learned in the hosting test.

## Sources

- https://docs.stellaralegal.com/docs/ai-websites/overview/
- https://docs.stellaralegal.com/docs/faq/can-i-host-my-own-website-files-or-a-custom-coded-app-on-the-platform/
- https://docs.stellaralegal.com/docs/faq/how-do-i-bring-an-existing-app-or-code-from-github-or-another-ai-app-builder/
- https://docs.stellaralegal.com/docs/faq/can-i-import-an-app-from-github-or-download-my-apps-source-code-and-database/
- Votel AI assistant's own answers, 2026-11-15 (self-reported, see UNVERIFIED)
- App Settings screen, 2026-11-15 (seen by the owner)

## Two products with similar names

| | Website | Web App |
|---|---|---|
| What it is | CDN-hosted static files with automatic SSL | An app set up by the AI assistant's app builder |
| How files get there | Raw file access over FTP, the API or the MCP connection, using the site's publishing credentials | The assistant clones or receives code, installs, builds and publishes |
| Backend | None | Can have server functions, secrets and its own database |
| Custom domains | Yes, added per site with a CNAME record | Yes, per the assistant; one confirmed attached |
| Who changes the code | Only whoever uploads | The assistant can, and commits automatically when GitHub is connected |

This app is a web app in the ordinary sense, but its backend is Supabase. On Votel it only needs static hosting, which either product can provide.

## Verified procedure

**Create a Website (from the docs)**

1. Settings, Websites, New Website.
2. Name it and choose a storage region (NY is the closest listed to Miami).
3. Create. A CDN hostname is assigned within seconds.
4. Manage drawer: copy the hostname, add custom domains, view publishing credentials.
5. After changing files, purge the cache.

**What gets deployed**

- Only the build output goes to Votel: the contents of `dist`, with `index.html` at the site root.
- Source code stays in GitHub. `dist` is never committed.
- Public build-time values (`VITE_` names) are fixed at build time. Changing one means rebuilding.
- Replace old files on each deploy; bundled file names change with every build.

**Custom domains in the agency account today**

- `stellarasystems.com` and `www.stellarasystems.com` on one site
- `stellaralegal.com` and `www.stellaralegal.com` on another
- Testing uses new subdomains of `stellarasystems.com`, first `weather-test.stellarasystems.com`.

**Web App settings (seen on screen)**

- Connected GitHub accounts: the organization is connected.
- Backups: download the app's code and change history as a zip.
- Environment variables with two types: "Secret, server only" and "Public". Secrets reach the app when its server functions are next deployed.

## Hosting test status (test repo `hosting-test-weather`)

- The assistant built the Vue test app with `npm ci` and `npm run build` and published it as a Web App.
- It reports the output is served as static files from a CDN, with no running process, and no recurring monthly fee for the app.
- `weather-test.stellarasystems.com` is attached and live over HTTPS.

Checks:

- [x] Home page loads on a phone at the custom subdomain (2026-11-15)
- [x] Opening `/city/miami` directly works (2026-11-15)
- [x] Refreshing `/city/miami` works (2026-11-15)
- [x] A Public environment variable with a `VITE_` name reaches the build after a rebuild (2026-11-15)
- [ ] A second subdomain attached to the same app loads
- [x] Credits used: 11.6 agent credits over 15 assistant runs for the whole test session (questions, import, build, publish, fixes and one rebuild), as reported by the assistant from the usage ledger (2026-11-15). The publish-and-fix sequence took 5.7 credits; the rebuild after changing a variable took 2.4. All rows were billed at $0.00 on this account.

## Rules for this project

- GitHub is the only home of the source. Code flows one way: GitHub to Votel.
- Do not connect Votel's GitHub sync to the product repository. It commits the whole workspace automatically, which would bypass tests and review.
- Limit the Votel GitHub app to selected repositories only.
- App secrets stay in Supabase, next to the functions that use them. Votel's "Public" variables may hold the Supabase URL and publishable key if Votel runs the build.
- What is live must be exactly the build that passed the tests.

## Discrepancies

- The FAQ says "There is no native GitHub tool". App Settings shows "Connected GitHub accounts", and the assistant describes a platform GitHub sync. The docs appear out of date. Confirm on screen before relying on either.

## UNVERIFIED

- Whether unknown paths fall back to `index.html` on a Website. (Confirmed for a Web App, 2026-11-15.)
- Any limit on custom domains per site or app; wildcard subdomain support.
- How the GitHub sync chooses a branch, and exactly what it commits.
- Whether a Website and a Web App are served from the same CDN setup.
- The assistant's claim that it can publish already-built files to a Website unchanged with the cache purged automatically.
- Whether a GitHub Action can upload to a Website's storage with the publishing credentials.
- Whether client sub-accounts share the agency's prepaid credits. (The $0.00 billing is explained by a prepaid credits plan; listed overage is $0.25 per credit. See `billing-subaccounts.md`.)
- Cost of a re-pull and rebuild after new commits; the one observed rebuild (a variable change) took 2.4 credits.

Last checked: 2026-11-15
