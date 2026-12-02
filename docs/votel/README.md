# Votel reference

Local notes on how Votel behaves, verified while planning this app. Read this file first, then only the one file that matches the task.

| File | Covers |
|---|---|
| `websites-apps.md` | Websites, Web Apps, hosting, domains, GitHub, environment variables |
| `workflows-crm.md` | Email sending API, sender identities, sync of contacts and events |
| `billing-subaccounts.md` | Agency account and sub-accounts, where things belong, credits |
| `voice-chat-agents.md` | Voice and chat agents (nothing verified for this app yet) |
| `app-services.md` | How an app uses Votel as a service: hosting, email, image generation through a workflow (webhook in, step, webhook out), and the agency template to sub-account snapshot pattern |
| `messaging.md` | Texting (10DLC brand and campaign), WhatsApp, and receiving email at a business's own domain |
| `whatsapp.md` | WhatsApp for a business: lessons from the first setup, then the clean procedure |

## Rules

- Votel's current help docs and tool schemas win over these notes. If they disagree, flag it; do not silently pick one.
- Each Votel MCP connection acts in exactly one account. Run `whoami` and state the account before any write.
- The connection named `Votel` acts in the agency account. `Lamo_Votel` acts in LAMO's sub-account (owner, 2026-11-25). `whoami` shows that account under its owner's personal name, not the business's, so check the id: it starts `7d0a8255`.
- Drafts are fine. Publishing, activating, sending email or SMS, buying numbers and deleting need explicit approval first.
- After verifying something new, update the matching file in place with a short procedure, the source link and the date.
- Never store credentials, raw tool output or customer data here. Mark guesses UNVERIFIED.

## Docs location

Help docs are white-labeled at `docs.stellaralegal.com`. Search them through the MCP connection (`search_help_docs`, then `read_help_article`). Endpoint schemas come from `get_api_reference`.

## Known gaps in the docs

- No article states whether a Website or Web App rewrites unknown paths to `index.html` (needed for history-mode routing).
- No article states a limit on custom domains per site or app, or wildcard support.
- The FAQ says there is no native GitHub tool, but App Settings shows a GitHub connection. See `websites-apps.md`, Discrepancies.

Last checked: 2026-11-25
