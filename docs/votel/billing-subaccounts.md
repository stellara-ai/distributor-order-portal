# Votel: accounts, sub-accounts and billing

## Purpose

Which Votel account each part of this product belongs in, and what is known about cost.

## Sources

- `whoami` on the agency connection, 2026-11-15
- Votel AI assistant's answers, 2026-11-15 (self-reported)

## Verified procedure

- The agency account is the owner's own account. It has client sub-accounts beneath it.
- A sub-account is a separate account. Nothing done in the agency account lands in it. Working inside a sub-account needs that sub-account's own MCP connection.

## Where things belong

| Thing | Account | Reason |
|---|---|---|
| The ordering app (one deployment for all distributors) | Agency account | It is the owner's product and serves every client |
| A distributor's public website | That distributor's sub-account | It is theirs, with their contacts and campaigns |
| Contacts and order events synced from the app | That distributor's sub-account | Keeps each client's CRM data separate |
| Test sites and test apps | Agency account | No client involved |

Preferred way to give a client its own address: attach the client's domain to the one shared site as a custom domain. Copying the app into each sub-account creates one deployment per client and is avoided unless the hosting test rules out the shared approach.

## Observed cost

- Vue test app as a Web App, whole test session on 2026-11-15: 11.6 agent credits over 15 assistant runs, covering questions, import, build, publish, fixes and one rebuild. Publish-and-fix sequence: 5.7 credits. Rebuild after a variable change: 2.4 credits. Source: the assistant's reading of the usage ledger.
- Every row was billed at $0.00 on the agency account.

## UNVERIFIED

- Why agent credits were billed at $0.00, and what a credit costs for a client sub-account or beyond any allowance.

- A hosted Web App's recurring fee is reported as $0.00 a month, with agent credits charged per build or update. Not confirmed against billing.
- The $9 a month website hosting figure mentioned by the owner. Not checked.
- Where usage appears: reported as Settings, Billing, Usage and Activity, Assistant.

Last checked: 2026-11-15
