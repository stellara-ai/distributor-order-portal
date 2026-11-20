# Domain Docs

How the engineering skills should consume this repo's domain documentation.

## Before exploring, read these

- **Terms:** `docs/architecture.md`, section "Words used in the code". This is the glossary.
- **Decisions:** `docs/decisions.md`, one dated line per decision. Read the lines that touch the area you are about to work in.

## Where a skill's output goes

- When a skill says to write or update `GLOSSARY.md`, update the "Words used in the code" table instead. Do not create a root `GLOSSARY.md`.
- When a skill says to record an ADR, add one dated line with the reason to `docs/decisions.md` instead. Do not create `docs/adr/`.
- Both are changes under `docs/`: ask the owner first.

## Use the glossary's vocabulary

When your output names a domain concept (an issue title, a refactor proposal, a test name), use the term from the table and avoid the words its last column rules out ("tenant", "company", "customer"). If a concept is missing, note the gap instead of inventing a term.

## Flag conflicts with decisions

If your output contradicts a line in `docs/decisions.md`, say so explicitly, with the date of the line, instead of silently overriding it.
