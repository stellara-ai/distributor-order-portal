# Distributor Order Portal: AI-First Design

15 Nov 2026. Design principles and guardrails for every AI feature. Build order is in `roadmap.md`.

## North star

Full automation where it is safe. People handle exceptions and give the two confirmations that carry legal weight: the customer sending the order and the receiver signing for delivery.

## Where the AI runs

The AI model is an outside service. Backend functions call it over the network with a secret key; the browser never holds an AI key and never calls a model directly. The TypeScript code is the dependable part (rules, prices, permissions, records). The model is called for the fuzzy part: turning messy human input into a structured proposal.

## Principles

**1. Every action is a tool first, a screen second.**
Create order, add item, confirm, adjust invoice, change price: each is one server function with fixed inputs and permission checks. The web screens, the order assistant, the admin chat and any AI agent all call the same functions. Nothing can be done in the UI that an agent cannot also do, and an agent can never do more than the logged-in user is allowed to.

**2. One intake pipeline for every channel.**
Whatever arrives becomes a draft order through the same path:

- Typed free text in the order assistant
- Spoken order in the order assistant
- Photo of a handwritten list
- Emailed spreadsheet (LAMO's current method)
- Text message (LAMO's one texting customer)
- Later: a phone call answered by a Votel voice agent

**3. AI proposes, code commits.**
The model only ever outputs a proposal: product, quantity, confidence. Prices, totals, invoice numbers and permissions are always computed by ordinary code from the database. The model never states a price.

**4. Exceptions, not processing.**
The admin inbox shows only what needs a decision: low-confidence matches, unusual quantities, unavailable items, shortages at delivery. Everything else flows through.

**5. The system learns from every correction.**
When a user fixes a match, the phrase is saved as an alias for that client. Aliases are checked before the model is called, so accuracy rises and cost falls over time.

**6. Autonomy is a setting, raised as trust is earned.**

| Level | Behavior |
|---|---|
| 1. Suggest | AI drafts, a person confirms every order |
| 2. Auto with review window | Clean orders confirm themselves after a short delay unless someone intervenes |
| 3. Fully automatic | Clean orders confirm and print immediately; only exceptions stop |

Each business starts at level 1. Moving up is based on measured accuracy.

## AI features by area

**Ordering**

- Order assistant: typed or spoken, Spanish, English or mixed, with one clarifying question per unmatched phrase
- Suggested order from history ("your usual Monday order")
- Checks before sending: a quantity far outside the norm, a usual item missing, a duplicate of today's order

**Operations**

- Combined pick list for the driver
- Reading the photo of a signed paper copy to spot handwritten cross-outs or shortage notes, flagged for review
- Draft invoice adjustments when a shortage is recorded, for the admin to approve

**Administration**

- Admin chat: questions in plain language, read-only at first
- Later: price updates by instruction or by uploading a supplier sheet, shown as a before-and-after list for approval

**Onboarding a new business**

- Upload a product spreadsheet, price sheet or old invoices
- The AI drafts the catalog, units, price lists, clients and locations
- The owner reviews and approves

**Later: outside access**

- An MCP server exposing the same tools

## Guardrails

- Every AI decision is logged: input, output, confidence, and what the person changed
- A test set of real past orders is replayed whenever the prompts or model change, and accuracy is tracked
- AI matching is limited to the catalog and price list of the client placing the order
- Model output, and any user or document content passed to a model, is treated as untrusted input and validated before use
- Money-affecting changes (prices, invoice adjustments) always need a person's approval at every autonomy level
- If the AI service is down, tapping quantities and the print queue still work

## Data model additions

Listed in `build-spec.md` section 5: intake_messages, ai_runs, product_aliases, and the autonomy setting on businesses. Order suggestions and exceptions tables are added in the phase that builds them.
