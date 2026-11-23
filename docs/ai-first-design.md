# Distributor Order Portal: AI-First Design

15 Nov 2026, rules for the assistant added 22 Nov 2026. Design principles and guardrails for every AI feature. Build order is in `roadmap.md`.

## North star

Full automation where it is safe. People handle exceptions and give the two confirmations that carry legal weight: the customer sending the order and the receiver signing for delivery.

## Where the AI runs

The AI model is an outside service. Only Supabase Edge Functions call it, over the network with a secret key kept in Supabase secrets; the browser never holds an AI key and never calls a model directly. A screen reaches an AI feature the way it reaches any server function: through its feature's `data/` folder. The TypeScript code is the dependable part (rules, prices, permissions, records). The model is called for the fuzzy part: turning messy human input into a structured proposal.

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
The model only ever outputs a proposal: product, quantity, confidence. Prices, totals, invoice numbers and permissions are always computed by ordinary code from the database. The model never states a price. It never writes to the database either: its proposal goes through the same use case a person's tap would, under the same rules in `@core`.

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

- Every AI call is logged: input, output, confidence, cost, response time, and what the person changed
- Prompts are files in version control. Each has a fixed set of example inputs with the expected result, run whenever that prompt or the model changes, and accuracy is tracked. Real past orders are replayed the same way from `inputs/`, which stays out of the repository
- AI matching is limited to the catalog and price list of the client placing the order
- Model output, and any user or document content passed to a model, is treated as untrusted input. Every model response is checked against a schema before it touches an order or any other record; a response that fails is retried once, then rejected, and the person carries on by hand
- Money-affecting changes (prices, invoice adjustments) always need a person's approval at every autonomy level
- Every AI feature has a manual path, so the app works when the AI fails or is down: tapping quantities, every screen and the print queue never wait on a model

## The assistant

The order assistant, the admin chat and voice are one tool-calling agent behind different screens.

- **Its tools are the existing use cases and reports.** It has no abilities of its own.
- **Questions use fixed query tools.** "How many people bought this product today" is answered by a report tool, with filters the model chooses. No model-written SQL in version 1.
- **Actions fill a draft, and the user confirms.** "Place the usual order" fills the draft for the person to check and send; the assistant never sends an order by itself. Other changes go through prepare and confirm (`build-spec.md`, "Tools for every action, setting and report").
- **Reports are data, shown by the app's own components.** The model chooses the report and its filters; every number comes from the tool, never from the model's own words.
- **It acts as the signed-in user.** Tools run with the user's own session under row-level security, never with the service key, and the model is offered only the tools that user's role allows.
- **Voice becomes text first,** then follows the text path.
- **About 30 real commands are the regression test,** in English and Spanish, each with the tool and inputs it should produce. They run with the prompt examples whenever a prompt or the model changes. Names and other details in them are invented: no real customer data in the repository.

On the screen, the assistant is its own feature (`architecture.md`, "Layers and where each lives").

## Data model additions

Listed in `build-spec.md` section 5: intake_messages, ai_runs, product_aliases, and the autonomy setting on businesses. Order suggestions and exceptions tables are added in the phase that builds them.
