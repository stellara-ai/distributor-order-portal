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
| Sign in (code by text or email) | [sign-in.md](sign-in.md) | `chooseSignInWay` (function `sign-in`, public), `deliverSignInCode` (function `send-email`); no agent tool |
| Sign an invoice | [sign-invoice.md](sign-invoice.md) | `recordDelivery` (function `signing`) |
| Mark an order delivered | [mark-delivered.md](mark-delivered.md) | `recordDelivery` (function `signing`) |
| Take the brand from the website | [brand-from-website.md](brand-from-website.md) | `readBrandFromWebsite` (function `settings`) |
| Set the business's brand | [brand.md](brand.md) | `changeSettings` (function `settings`) |
| Manage roles | [roles.md](roles.md) | `listRoles`, `saveRole`, `removeRole`, `setMemberRole`, `setLocationRole` (function `settings`) |
| See as customer | [see-as-customer.md](see-as-customer.md) | `seeAsCustomer` (function `settings`) |
| Set signing and drivers | [customers-see.md](customers-see.md) | `changeSettings`, `saveSigningChoices` (function `settings`) |
| Handle an order that needs a look | [needs-a-look.md](needs-a-look.md) | `handleLook` (function `orders`) |
| Give a reason to cancel an order or void an invoice | [cancel-and-void-reasons.md](cancel-and-void-reasons.md) | `cancelOrderByBusiness`, `correctInvoice` (function `orders`); the lists through `changeSettings` (function `settings`) |
| Set the next order number | [order-number.md](order-number.md) | `changeSettings` (function `settings`), setting `orders.nextNumber` |
| Record a payment | [record-a-payment.md](record-a-payment.md) | `recordPayment` (function `payments`) |
| Apply credit | [apply-credit.md](apply-credit.md) | `applyCredit` (function `payments`) |
| Reverse a payment, or move it | [reverse-a-payment.md](reverse-a-payment.md) | `reversePayment`, `reverseApplication` (function `payments`) |
| Credit memos | [credit-memos.md](credit-memos.md) | `creditMemos`, `issueCreditMemo`, `voidCreditMemo` (function `payments`) |
| Set the opening balance | [opening-balance.md](opening-balance.md) | `previewOpeningBalance`, `setOpeningBalance`, `openingBalance` (function `payments`) |
| See what is owed | [what-is-owed.md](what-is-owed.md) | `listOwedInvoices` (function `payments`) |
| Find a payment | [find-a-payment.md](find-a-payment.md) | `findPayments` (function `payments`) |
| See a client's balance and the aging report | [client-balance.md](client-balance.md) | `clientBalance`, `agingReport` (function `payments`) |
| Billing contacts | [billing-contacts.md](billing-contacts.md) | `saveBillingContacts` (function `payments`) |
| Send a statement | [send-a-statement.md](send-a-statement.md) | `prepareStatement`, `sendStatement`, `cancelStatement`, `listStatements`, `getStatement` (function `payments`) |
| Notifications and events | [notifications-and-events.md](notifications-and-events.md) | `readEventSettings`, `saveEventSettings`, `saveTellEveryone` (function `settings`); `myEvents`, `setMyEvent`, `setMyOthersOrders` (function `notifications`) |
| Set up payments | [payments-setup.md](payments-setup.md) | `changeSettings`, `saveClientPayments` (function `settings`) |
| Choose what customers can use | [customer-features.md](customer-features.md) | `changeSettings`, `saveClientFeatures` (function `settings`) |
| Keep and use favorites, and reminders | [favorites.md](favorites.md) | `saveFavorite`, `setFavoriteLines`, `setFavorite`, `removeFavorite`, `skipFavorite`, `setReminder` (function `orders`) |
| Let a favorite send on its own | [favorites-send-on-their-own.md](favorites-send-on-their-own.md) | `setFavoriteAutoSend`, `answerScheduledSend` (function `orders`) |
| Keep the products | [products.md](products.md) | `listProducts`, `saveProduct`, `importProducts` (function `settings`) |

## Coverage of the whole app

Every use case the server offers is listed here, once, with its page or the page it is waiting for. A test (`src/app/__tests__/helpCoverage.spec.ts`) reads the functions in `supabase/functions/*/index.ts` and fails when a use case is missing from this table, when a page listed here does not exist, does not name its use case or has no "Tool for agents" section, or when the number of pages still waiting grows. A new feature therefore cannot ship without either its page or a visible line here.

The in-app help screen (task Q.2 in `build-plan.md`) shows these same pages to people, and the tool catalog (task 1.30) turns their tool sections into the tools agents call.

| Use case | Function | Page |
|---|---|---|
| `submitOrder` | orders | waiting: send-an-order.md |
| `changeOrder` | orders | waiting: change-a-sent-order.md |
| `askToCancel` | orders | waiting: ask-to-cancel.md |
| `saveFavorite` | orders | [favorites.md](favorites.md) |
| `setFavorite` | orders | [favorites.md](favorites.md) |
| `setFavoriteLines` | orders | [favorites.md](favorites.md) |
| `removeFavorite` | orders | [favorites.md](favorites.md) |
| `skipFavorite` | orders | [favorites.md](favorites.md) |
| `setReminder` | orders | [favorites.md](favorites.md) |
| `setProductLook` | orders | [customer-features.md](customer-features.md) |
| `setFavoriteAutoSend` | orders | [favorites-send-on-their-own.md](favorites-send-on-their-own.md) |
| `answerScheduledSend` | orders | [favorites-send-on-their-own.md](favorites-send-on-their-own.md) |
| `confirmOrder` | orders | waiting: confirm-an-order.md |
| `undoConfirm` | orders | waiting: confirm-an-order.md |
| `editLine` | orders | waiting: change-order-lines.md |
| `addLine` | orders | waiting: change-order-lines.md |
| `answerCancel` | orders | waiting: answer-a-cancel-request.md |
| `cancelOrderByBusiness` | orders | [cancel-and-void-reasons.md](cancel-and-void-reasons.md) |
| `moveDelivery` | orders | waiting: move-the-delivery-day.md |
| `saveDeliveryTimes` | orders | waiting: delivery-times.md |
| `handleLook` | orders | [needs-a-look.md](needs-a-look.md) |
| `invoiceOrder` | orders | waiting: invoice-an-order.md |
| `correctInvoice` | orders | [cancel-and-void-reasons.md](cancel-and-void-reasons.md) |
| `setLoaded` | orders | waiting: load-the-truck.md |
| `setStopOrder` | orders | waiting: load-the-truck.md |
| `saveView` | orders | waiting: saved-views.md |
| `removeView` | orders | waiting: saved-views.md |
| `setViewBar` | orders | waiting: saved-views.md |
| `printInvoice` | print | waiting: print-an-invoice.md |
| `recordDelivery` | signing | [sign-invoice.md](sign-invoice.md) |
| `markRead` | notifications | waiting: notifications.md |
| `myEvents` | notifications | [notifications-and-events.md](notifications-and-events.md) |
| `setMyEvent` | notifications | [notifications-and-events.md](notifications-and-events.md) |
| `setMyOthersOrders` | notifications | [notifications-and-events.md](notifications-and-events.md) |
| `setMyLanguage` | notifications | waiting: notifications.md |
| `mySmsConsent` | notifications | waiting: notifications.md |
| `setMySmsConsent` | notifications | waiting: notifications.md |
| `pushKey` | notifications | waiting: notifications.md |
| `addPushDevice` | notifications | waiting: notifications.md |
| `removePushDevice` | notifications | waiting: notifications.md |
| `myAlertDevices` | notifications | waiting: notifications.md |
| `readSettings` | settings | waiting: settings.md |
| `changeSettings` | settings | [brand.md](brand.md) |
| `setBrandImage` | settings | waiting: brand-images.md |
| `readBrandFromWebsite` | settings | [brand-from-website.md](brand-from-website.md) |
| `saveSigningChoices` | settings | [customers-see.md](customers-see.md) |
| `readEventSettings` | settings | [notifications-and-events.md](notifications-and-events.md) |
| `saveEventSettings` | settings | [notifications-and-events.md](notifications-and-events.md) |
| `saveTellEveryone` | settings | [notifications-and-events.md](notifications-and-events.md) |
| `listRoles` | settings | [roles.md](roles.md) |
| `saveRole` | settings | [roles.md](roles.md) |
| `removeRole` | settings | [roles.md](roles.md) |
| `setMemberRole` | settings | [roles.md](roles.md) |
| `setLocationRole` | settings | [roles.md](roles.md) |
| `seeAsCustomer` | settings | [see-as-customer.md](see-as-customer.md) |
| `listMembers` | settings | waiting: team.md |
| `inviteMember` | settings | waiting: team.md |
| `changeMember` | settings | waiting: team.md |
| `listPrinters` | settings | waiting: printers.md |
| `savePrinter` | settings | waiting: printers.md |
| `removePrinter` | settings | waiting: printers.md |
| `listRoutes` | settings | waiting: routes.md |
| `saveRoute` | settings | waiting: routes.md |
| `removeRoute` | settings | waiting: routes.md |
| `setRouteStops` | settings | waiting: routes.md |
| `setDayDriver` | settings | waiting: routes.md |
| `moveStopForDay` | settings | waiting: routes.md |
| `listClients` | settings | waiting: customers.md |
| `clientDetail` | settings | waiting: customers.md |
| `saveClient` | settings | waiting: customers.md |
| `saveLocation` | settings | waiting: customers.md |
| `inviteCustomer` | settings | waiting: customers.md |
| `changeCustomer` | settings | waiting: customers.md |
| `clientSettings` | settings | waiting: customer-settings.md |
| `saveClientSettings` | settings | waiting: customer-settings.md |
| `suggestAddresses` | settings | waiting: addresses.md |
| `pickAddress` | settings | waiting: addresses.md |
| `checkAddress` | settings | waiting: addresses.md |
| `listProducts` | settings | [products.md](products.md) |
| `saveProduct` | settings | [products.md](products.md) |
| `importProducts` | settings | [products.md](products.md) |
| `setProductPhoto` | settings | waiting: product-photos.md |
| `generateProductPhoto` | settings | waiting: product-photos.md |
| `answerProductPhoto` | settings | waiting: product-photos.md |
| `listPriceLists` | settings | waiting: price-lists.md |
| `priceListDetail` | settings | waiting: price-lists.md |
| `savePriceList` | settings | waiting: price-lists.md |
| `removePriceList` | settings | waiting: price-lists.md |
| `setPrices` | settings | waiting: price-lists.md |
| `importPrices` | settings | waiting: price-lists.md |
| `assignPriceList` | settings | waiting: price-lists.md |
| `recordPayment` | payments | [record-a-payment.md](record-a-payment.md) |
| `applyCredit` | payments | [apply-credit.md](apply-credit.md) |
| `reversePayment` | payments | [reverse-a-payment.md](reverse-a-payment.md) |
| `setOpeningBalance` | payments | [opening-balance.md](opening-balance.md) |
| `openingBalance` | payments | [opening-balance.md](opening-balance.md) |
| `previewOpeningBalance` | payments | [opening-balance.md](opening-balance.md) |
| `reverseApplication` | payments | [reverse-a-payment.md](reverse-a-payment.md) |
| `listOwedInvoices` | payments | [what-is-owed.md](what-is-owed.md) |
| `findPayments` | payments | [find-a-payment.md](find-a-payment.md) |
| `clientBalance` | payments | [client-balance.md](client-balance.md) |
| `agingReport` | payments | [client-balance.md](client-balance.md) |
| `saveBillingContacts` | payments | [billing-contacts.md](billing-contacts.md) |
| `prepareStatement` | payments | [send-a-statement.md](send-a-statement.md) |
| `sendStatement` | payments | [send-a-statement.md](send-a-statement.md) |
| `cancelStatement` | payments | [send-a-statement.md](send-a-statement.md) |
| `listStatements` | payments | [send-a-statement.md](send-a-statement.md) |
| `getStatement` | payments | [send-a-statement.md](send-a-statement.md) |
| `creditMemos` | payments | [credit-memos.md](credit-memos.md) |
| `issueCreditMemo` | payments | [credit-memos.md](credit-memos.md) |
| `voidCreditMemo` | payments | [credit-memos.md](credit-memos.md) |
| `saveClientPayments` | settings | [payments-setup.md](payments-setup.md) |
| `saveClientFeatures` | settings | [customer-features.md](customer-features.md) |
