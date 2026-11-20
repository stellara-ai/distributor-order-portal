# Distributor Order Portal

Ordering, invoicing and delivery confirmation for wholesale distributors. Customers order by tapping, typing or speaking in English or Spanish; invoices are created automatically; deliveries are confirmed against the invoice.

Status: phase 1A in progress. The current task is at the top of `docs/build-plan.md`.

## Layout

| Path | What it is |
|---|---|
| `CLAUDE.md` | Working rules for Claude Code in this repository |
| `docs/roadmap.md` | Build order and the exit checks that gate each phase |
| `docs/build-spec.md` | Features, data model, flows, costs |
| `docs/ai-first-design.md` | AI design principles and guardrails |
| `docs/build-plan.md` | Task list for the current phase |
| `docs/decisions.md` | Dated decision log |
| `docs/platform-notes.md` | Facts checked against Supabase, Intuit and hosting docs |
| `docs/hosting-test.md` | The phase 0 test app and its checks |
| `docs/proven-options.md` | Stack choices and how far each is proven; the reference for future apps |
| `docs/votel/` | How Votel behaves: hosting, email, accounts |
| `.claude/skills/production-app-blueprint/` | Engineering baseline and Definition of Done |
| `inputs/` | Client files and recordings. Ignored by git. Never commit. |

## Getting started

1. Open the folder in VS Code with Claude Code.
2. Ask Claude Code to read `CLAUDE.md` and `docs/build-plan.md` and report the current phase and task.
3. Run `npm install`, then `npm run dev`. The commands are listed in `CLAUDE.md`.
