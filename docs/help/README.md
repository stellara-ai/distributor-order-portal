# Help

One file per task: one source each for the people who use the app and for the AI agents that act through it. The app is AI-first, so every task a person does on a screen is also a tool an agent calls: the in-app assistant, the admin chat, or an outside AI app over MCP. Both go through the same use case and the same permission check.

Each file has the same parts:

1. **What it does**: one or two lines.
2. **Who may**: the permission, and who has it by default.
3. **Rules**: what the code enforces, whoever asks.
4. **What follows**: what changes, and who is told.
5. **Steps on screen**: in English, then in Spanish, using the exact words on the screen.
6. **Tool for agents**: its name, what the model is told, its input, read or write, whether a person confirms it, and its permission.

The tool sections are written ahead of the tool catalog (task 1.30). Once the catalog exists, each tool is generated from its use case, input schema and permission. This text becomes its description, and a test fails when a tool has no help or a help names a tool that does not exist. Until then, keep each tool section in step with its use case by hand.

| Task | File | Use case |
|---|---|---|
| Sign an invoice | [sign-invoice.md](sign-invoice.md) | `recordDelivery` (function `signing`) |
| Mark an order delivered | [mark-delivered.md](mark-delivered.md) | `recordDelivery` (function `signing`) |
| Take the brand from the website | [brand-from-website.md](brand-from-website.md) | `readBrandFromWebsite` (function `settings`) |
| Set the business's brand | [brand.md](brand.md) | `changeSettings` (function `settings`) |
| Manage roles | [roles.md](roles.md) | `listRoles`, `saveRole`, `removeRole`, `setMemberRole`, `setLocationRole` (function `settings`) |
| See as customer | [see-as-customer.md](see-as-customer.md) | `seeAsCustomer` (function `settings`) |
| Set what customers see, signing and drivers | [customers-see.md](customers-see.md) | `changeSettings`, `saveSigningChoices` (function `settings`) |
| Handle an order that needs a look | [needs-a-look.md](needs-a-look.md) | `handleLook` (function `orders`) |
| Give a reason to cancel an order or void an invoice | [cancel-and-void-reasons.md](cancel-and-void-reasons.md) | `cancelOrderByBusiness`, `correctInvoice` (function `orders`); the lists through `changeSettings` (function `settings`) |
| Set the next order number | [order-number.md](order-number.md) | `changeSettings` (function `settings`), setting `orders.nextNumber` |
