# WhatsApp for a business, through Votel

Two parts: what happened while setting it up for the first business (lessons, dated, kept even
when they turn out wrong), then the clean procedure for the next one. The procedure is copied into
`docs/onboarding-a-business.md`, section 7, once a business has gone through it end to end.

## Lessons learned

**2026-12-01: decisions before starting**

- **Which number.** The business's main line was the owner's personal mobile, already in WhatsApp
  with private chats. Connecting it, even in "keep the WhatsApp Business app" mode, copies up to 90
  days of the phone's chat history into Votel. Rejected: personal and sensitive chats would land in
  the business's inbox. The business's Votel number bought for texting (+1 786-744-7928) was used
  instead, in "use only in Votel" mode. One number for calls, texts and WhatsApp.
- **Which Facebook login.** The first idea was a new Facebook account "for the business". Meta's
  help says a business portfolio is created with "your Facebook profile or a managed Meta account";
  a managed account needs Meta's Organization Manager (built for large organizations). A made-up
  profile for a business is what Meta's automated fake-account checks flag, and a flagged account
  takes the WhatsApp number down with it. Also, one person "can personally create up to 2 business
  portfolios", so the agency owner should not create each client's portfolio from their own
  profile. Decision: the business's owner creates the portfolio with their own real profile and adds
  Stellara as an admin. Source: facebook.com/business/help/1710077379203657, read 2026-12-01.
- **What Votel offers** (Messaging Channels help article, read 2026-12-01): WhatsApp is beta; turn on
  Social Inbox and WhatsApp Business in Settings → Labs; connect in Settings → Integrations → Social
  Media → Add Social Media Account → WhatsApp, which opens Meta's sign-up. Two modes: keep the
  number in the WhatsApp Business app (QR code, mirrored both ways, 90 days of history, 20 messages
  a second, no groups or calls through Votel), or use it only in Votel (it must not be active in
  any WhatsApp app). An AI agent can answer WhatsApp; it pauses 10 minutes (0 to 1440) after a reply
  from the phone app.
- **Gap for the app's notices.** Business-started messages need templates Meta approves. Votel's API
  can list a connected account's approved templates (`GET /api/integrations/{id}/whatsapp/templates`)
  and its numbers, but no documented endpoint or workflow step sends one. Replies inside a
  conversation the customer opened work from the inbox. Asked of Votel support: how to send an
  approved template from the API or a workflow.

**2026-12-01: how the app can send WhatsApp at all**

Whoever sends (Votel, Twilio, Meta directly), automatic WhatsApp messages need a Meta business
portfolio with a WhatsApp Business account, a number on it, and templates Meta approves. Drivers
count like customers: to WhatsApp they are people the business writes to first. The business may
write freely only within 24 hours of the person's last message; anything else is an approved
template, one per event and language, and Meta charges per template message. (From knowledge of
Meta's platform, not from Votel's docs.)

| Way | For | Against |
|---|---|---|
| Votel (chosen first) | One inbox with texts and email; the AI agent can answer | No documented way to send a template from the API or a workflow; waits on Votel support |
| Meta's WhatsApp Cloud API, from the app's server | Full control of templates and delivery status; no dependence on a beta | We build and keep it; UNVERIFIED whether the same number can also sit in Votel's inbox |
| Twilio or a similar provider | None over the two above | Same Meta requirements, another vendor and bill |
| A wa.me button | No Meta setup, free, works today | Not automatic; sent by a person from their own WhatsApp |
| Tools driving WhatsApp Web | None | Against WhatsApp's rules; numbers get banned. Never |

Decision (recommended to the owner): create the portfolio in every case. Customers' notices go on
WhatsApp through Votel if support confirms template sending, else through Meta's API from the
server. Drivers stay on push and in-app (built, free), with a wa.me button for the office's one-off
messages; WhatsApp for drivers only if push is ignored.

**2026-12-01: no Labs switch needed**

Votel's help says to turn on Social Inbox and WhatsApp Business in Settings → Labs first. In the
business's sub-account neither switch exists any more (Labs lists only Reactivation Agents and
Objects), and WhatsApp is already offered: Settings → Integrations → Social Media → Add Social
Media Account lists WhatsApp ("Configure WhatsApp Business channels") beside Instagram, Facebook,
Telegram and others. The help article is out of date on this point. Nothing was changed.

**2026-12-01: the portfolio**

- Created from the owner's own Facebook session in the browser: business.facebook.com opened Meta's
  "Create your business portfolio" form directly (name prefilled from the profile). Name
  `LAMO Distributor Corp`, business email `support@lamodistributor.com`. Created at once: business
  id 4061763267453036.
- Meta then asks to confirm the business email. The email reached support@ in Votel within a
  minute, but Votel's inbox shows its "Confirm now" link as `[REDACTED]`, and the activity log cuts
  the body before the link. So a business email answered only in Votel cannot confirm Meta's link
  from Votel: use an address with a normal mailbox for the portfolio, or confirm from the copy in the
  owner's own mailbox if it carries the link.
- The owner confirmed from the copy in their own Gmail (it carried the link), then Stellara was
  invited from the portfolio's Settings → People → Invite people: email, **Full access: Everything**,
  no assets yet (none exist), Invite. The invitation lasts 30 days and is accepted from the invited
  email while signed in to the invitee's own Facebook.
- The support-inbox agent sent its automatic acknowledgment to notification@facebookmail.com. Harmless,
  but the agent should skip no-reply senders.

**2026-12-01: connecting the number (about 10 minutes, all in the browser)**

- Votel → Settings → Integrations → Social Media → Add Social Media Account → WhatsApp asks how the
  number works first; "Use this number only in <account>" was chosen.
- **Votel's WhatsApp runs through a third party, Zernio** (zernio.com, shown by Meta as "Social Media
  Connector"). Meta's Login for Business window asks to share with it: the business portfolio, the
  WhatsApp account and a messaging account "<business> - Zernio", with rights to manage the WhatsApp
  accounts, manage and read conversations, and log events to Meta. Accepting also accepts Meta's
  WhatsApp Business Platform, Cloud API and Marketing Messages API terms. The owner approved it, on
  condition that optional data sharing is off. Zernio is to be named in the business's Privacy Policy
  review as a service provider handling WhatsApp messages.
- Meta's steps: the phone number (Votel's number, verify by **text message**: the code arrived as an
  inbound text in Votel's message log within seconds, from short code 29283, readable with
  `get_activity_detail`, so no one needs to be by a phone); the business assets (Meta preselected the
  portfolio and "Create a WhatsApp Business account"); business information (name, category **Food
  and Grocery**, country, website, time zone); the **display name** customers see (`LAMO
  Distributor`, the website's and the 10DLC trading name); then a review screen.
- The review screen has two optional boxes, ticked by default: "Instruct Meta to automatically
  identify order and lead events" and "Turn on insights for your business". Both were unticked.
- Then "Your account is connected to Zernio. Zernio will verify your business, and you'll receive an
  email." Meta offered "Add a payment method" (needed to start conversations and for more than 1,000
  service messages a month): **skipped** for now, the owner's decision later.
- Back in Votel the card reads "Whatsapp - @+1 786-744-7928, Lamo Distributor Corp only, Available".
- **Inbound test passed** (2026-12-01 22:37 ET): a WhatsApp "Hello" from Stellara's phone landed in
  the business's Votel message log as channel `whatsapp`, provider `social`, within seconds. A minute
  earlier Meta's own WhatsApp account (+1 646-589-4168) sent the number "Continue setting up your
  account", which lands in the same inbox: Meta's remaining steps (business verification, payment)
  are listed there and in Meta's WhatsApp Manager.
- **A reply went to the wrong number.** Two website test inquiries used the same email with
  different names and phones; Votel kept one contact (deduplicated by email) holding the latest
  name and phone (+1 305-…). The WhatsApp "Hello" from +1 786-… was filed under that contact, and the
  reply typed in Votel's inbox was sent to the **contact's saved phone**, not to the number that
  wrote in (status "sent", not "delivered": Meta likely refused it, as that number had not written).
  Risk with real customers: a reply can reach another person when a contact's saved phone differs
  from their WhatsApp number. Fix used: the test contact was deleted (soft delete, no restore in the
  app) so the next message creates a contact keyed to its own number. Asked of Votel support: does a
  WhatsApp reply go to the number that wrote in, or to the contact's phone field?

**2026-12-01 (about 22:45 ET): the number was banned**

- Minutes after the first inbound message, the next WhatsApp to the number stayed at one check. Meta's
  WhatsApp Manager showed the number **Banned** (quality rating still High) and the account "Account
  Disabled: does not comply with WhatsApp Business's Commerce Policy. You can request a review if you
  believe this is incorrect. View details in Business Support Home". Votel still showed the channel
  "Available".
- Not known which signal caused it. What Meta saw in the hour before: a business portfolio created
  minutes earlier, unverified, no Facebook Page; the WhatsApp account created by a third-party app
  (Zernio) in the same session; all steps done quickly in an automated browser; two free-form replies
  sent to a number that had never written to the business (outside any 24-hour window), both refused.
  Category Food and Grocery is allowed by Meta's Commerce Policy, so the category alone is unlikely.
- The review is requested in Business Support Home, which a portfolio owner with no Facebook Page or
  Instagram profile cannot open ("does not have access to any Facebook Pages or Instagram profiles").
- Lessons for the next business, before connecting WhatsApp: give the portfolio a Facebook Page and
  start **business verification** first; let a day pass after creating the portfolio; never reply from
  the inbox to a number that has not written in; never try another number or account after a ban
  (Meta treats that as evasion).

**2026-12-01 (about 23:00 ET): review requested**

- To reach the review, a Facebook Page was created inside the portfolio (Settings → Accounts →
  Pages → Add → Create a new Facebook Page: "LAMO Distributor", categories Food Wholesaler and
  Wholesale Grocer, a one-line bio). The way in that worked: WhatsApp Manager → Overview → "View
  details in Business Support Home", which opens the account's own issue page.
- That page gave a sharper reason than the overview: "disabled LAMO Distributor Corp and its
  WhatsApp Business accounts due to activity that does not comply with WhatsApp's Business Terms of
  Service: breach of Terms of Acceptable Use. Duration: Permanent", with no messages in or out and no
  numbers can be added. **Request review** opened a box for optional details; the owner-approved
  text (who the business is, what it sells, that the only messages were the team's own tests and two
  replies misdirected by a contact mix-up) was sent. Meta: "Reviews typically take 24 to 48 hours",
  outcome by email and in Business Manager.
- Stellara's pending invitation was widened to the new Page (full access) and resent.
- Next: business verification (legal documents) for the portfolio, then wait for the review.

**2026-12-01 (about 23:10 ET): business details and verification**

- Stellara's own Facebook accepted the invitation: two people with full access (backup admin in
  place). Everything below was done from Stellara's own session.
- Settings → **Business info** → Business details had only the portfolio name, the country and the
  website. Filled from the state register: legal name exactly as registered (`LAMO DISTRIBUTOR
  CORP.`), street address, city, state, ZIP, the business phone shown on the website, and the EIN
  ("used to find potential matching business records").
- Verification is not where older guides put it. Settings → Authorizations and verifications holds
  only ad authorizations; Business info → "Business verification status: Unverified → View details"
  opens Security Center, which said **"Your organization does not need to be verified."** Meta offers
  verification only when a feature calls for it (an active WhatsApp account, higher limits); with the
  WhatsApp account disabled it is not offered.
- Florida's register (Sunbiz) shows each company's filings under Document Images, free, including
  the Articles of Incorporation ("Domestic Profit" filing). Automated downloads get a web page
  instead of the PDF; clicked in a normal browser the PDF opens. Keep it for verification later.
- Data sharing on Business info: both WhatsApp event-sharing switches were already off.

**2026-12-02: the review lifted the ban, verification required**

- After the review, WhatsApp Manager showed the number **Connected** (quality High), and the account's
  issue page changed from "Disabled" to **"Account Restricted: Before you can begin messaging, you
  will need to verify your business"**: no replying, no starting conversations, no numbers added,
  until verified. A **Start verification** button appeared there, the way into business
  verification that Security Center had not offered while the account was disabled.
- Verification steps (from Security Center, "Eligible for verification"): country; business type
  (**Private Company**: Meta's "Corporation" means publicly listed); EIN, legal name and trading
  name; address; a phone that can receive a code (the business's Votel number, so the code is
  readable there); a reCAPTCHA the person at the keyboard solves; then "Select your business" from
  public records. Two records matched: pick the one whose masked IDs include the EIN's last digits.
- The connection step offered only **identity verification: a personal ID of someone connected to
  the business**. That has to be the officer in the public record (the owner), signed in to their own
  Facebook, uploading their own ID. Stellara's admin cannot complete it for them; stopped there.
- 2026-12-02: the owner signed in to their own Facebook in the browser; Meta kept the earlier steps
  ("Pending submission", Continue). The same choices were made again; the identity step opens the
  file picker directly (the browser tool then cannot read the page until a file is chosen), so the
  ID upload and submit were done by hand at the keyboard. Status: **In review**. An iPhone photo of
  an ID comes as HEIC: convert to JPG before uploading. The temporary copy was deleted afterwards.
- 2026-12-02 (same day): Security Center reads **"Your business is verified"**, but under "WhatsApp
  Business Platform" it says "Additional information needed / Needs more information" and links to
  WhatsApp Manager. There the account is still "Account Restricted ... verify your business", and the
  setup guide (3 of 8 tasks) ticks "Your business is verified" while "Resolve your account issues"
  still says to verify. The two parts of Meta disagree for a while after verification; the restriction
  is expected to clear on its own. If it has not after a day, request a review again from the
  account's page in Business Support Home or contact WhatsApp support from WhatsApp Manager.
  Remaining setup tasks: payment method for template messages, the first message, template how-to.
  Meta asked again to turn on message-event data sharing: answered "Not now".
- Later the same day the restriction cleared on its own: WhatsApp Manager no longer showed "Account
  Restricted", the account's page in Business Support Home listed only the usual policy sections, and
  the limit read "Business-initiated conversations: 0 of 250". Timeline for the first business: ban
  minutes after connecting, review lifted it within about 12 hours, verification approved and the
  restriction cleared within the next day.
- **Both directions verified (2026-12-02 11:41–11:42 ET):** a WhatsApp from Stellara's phone landed
  in Votel under a new contact named from the sender's WhatsApp profile (no other phone saved on
  it), together with the message held from the day before; the reply typed in Votel's inbox went to
  the sender's own number (+1 786-375-…) and arrived on the phone from "LAMO Distributor". The log
  shows Votel's status "sent" for it (Votel does not show "delivered" for WhatsApp).

**2026-12-03: templates sent through Votel's API (verified)**

- A template is made in Meta's WhatsApp Manager → Message templates → Create template: category
  Utility, type Default, a name in lowercase with underscores, one language, the body, a sample for
  each variable, Submit for review. Typing `{{` in the body inserts the next variable by itself.
  The first one was approved within minutes ("Active - Quality pending" until it has been sent).
- A payment method in WhatsApp Manager is needed before any template is sent.
- Votel's `POST /api/messaging/send` with `sender_type: whatsapp` and `sender_identifier` = the
  WhatsApp channel's id (from the channel list) takes `WhatsAppMessageData`, which is not in the
  public reference. Read from Votel's validation errors: `recipient` (the number in digits, country
  code included, no `+`: "+1…" is refused), `content` (required), `contact_id`, `template_name`,
  `template_language` (exactly as created, e.g. `en`), `template_params` (a flat list, in order).
  It answers `status: queued` and no provider message id; the message log shows "sent" and never
  "delivered" for WhatsApp, so arrival is checked on the phone.
- With `template_name` given, the template is sent and `content` is not: a test with different words
  in `content` received the template's words. Votel passes the fields through to Zernio, whose own
  API takes the same three template fields (docs.zernio.com, "WhatsApp templates", read through
  Context7 on 2026-12-03).
- Arrived: inside an open 24-hour window, and on a phone that had never written to the business (the
  case templates exist for). Did not arrive: the very first send, minutes after the template and the
  payment method were added, outside any window. Votel said "sent" for it; Meta's count stayed at 0.
  Likely too soon after approval or the card; not retested.
- Meta's template list counts sends a while after they go ("Fewer than 1,000 sends").
- **2026-12-08: a template's PDF (verified field, UNVERIFIED behavior).** A second invalid probe
  named one more field of `WhatsAppMessageData`: `media_url` (a string). Nothing else for files:
  `header_media`, `headerMedia`, `document_url`, `attachments`, `media` and `components` are ignored
  without error. Zernio itself takes a per-send header file as `headerMedia` (a public link) and,
  without one, fills a document header with the sample file given at Meta's review
  (docs.zernio.com, "Create inbox conversation", read through Context7 on 2026-12-08). Whether
  Votel passes `media_url` on as Zernio's `headerMedia` for a template is not yet tested: until a
  real send proves it, never send a template with a document header through Votel, or the reader
  gets the review's sample file.
- **2026-12-09: a template with a link button, end to end (verified).** A step taken in the app (the
  office kept an order a customer had asked to cancel) made the app send an approved Utility
  template with three blanks and a URL button whose blank is the page's path and query, through
  `POST /api/messaging/send`. It arrived on the phone within a minute, and the button opened that
  page of the app. The button's blank is sent as the last entry of `template_params`, after the
  body's blanks. Source: a real send on staging, confirmed on the phone by the owner.
- Lesson: when the field list of a request is not published, send it deliberately invalid values
  (wrong types, so nothing can go out); the validation error names every field it knows.

**Pricing (Meta's pricing page, rules effective 2026-10-01, read 2026-12-02)**

- Meta charges per **delivered** message, by category and the recipient's country; messages people
  send to the business are free.
- A message the business starts is always a template and always charged, whoever receives it: the
  business's own drivers and staff count the same as customers. A payment method in Meta is needed.
- Utility templates (order and delivery notices) are charged even inside the 24-hour window.
- Free-form replies inside the window ("service" messages): the first **1,000 a month per number**
  are free, then charged.
- Free entry point window: a person arriving from a Click-to-WhatsApp ad or the Facebook Page's
  WhatsApp button, answered within 24 hours, opens 72 hours in which all messages are free.
- US rates are on Meta's rate card (CSV on that page). A third-party summary gives about $0.0034 per
  utility or service message and $0.025 per marketing message: UNVERIFIED against the card. At that
  rate 900 driver notices a month cost about $3. Meta may change rates on the first day of a quarter.
- Push and in-app notices from the app cost nothing, so WhatsApp to drivers is an addition, not a
  replacement.

## Steps for the business's owner (Spanish, to send as they are)

**Crear el portafolio comercial de Meta (unos 10 minutos, en una computadora)**

1. Entre a **business.facebook.com** con **su propio Facebook**. Si no tiene Facebook, primero cree
   uno normal en facebook.com con su nombre real. No cree un Facebook "del negocio": Meta lo puede
   bloquear y con él se perdería el WhatsApp.
2. Arriba a la izquierda, abra el menú debajo de **Inicio** (Home).
3. Haga clic en **Crear un portafolio comercial** (Create a business portfolio).
4. Nombre: **LAMO Distributor Corp** (sin punto ni otros signos).
5. Escriba su nombre y apellido, y como correo del negocio: **support@lamodistributor.com**.
6. Haga clic en **Crear**.
7. Meta envía un correo para confirmar; le llega una copia a lamodistributor@gmail.com. Abra el
   enlace del correo.

**Darle acceso a Kerwin (2 minutos)**

1. En el portafolio nuevo: **Configuración → Personas → Agregar personas** (Settings → People → Add
   people).
2. Escriba el correo de Kerwin y elija **control total** (administrador).
3. Kerwin acepta la invitación desde su Facebook y hace el resto: conectar WhatsApp en Votel y la
   verificación del negocio.

No hace falta página de Facebook, cuenta de anuncios ni Instagram.

**2026-12-10: Stellara's own Meta app, for templates in every business's account**

- Rule (owner): one source of truth for what every business shares, pushed to each business's
  account; Stellara owns the product's app, each business owns its portfolio and number
  (`docs/architecture.md`, "Product level or business level").
- LAMO's portfolio showed **Business verification complete** in Meta's app-creation screen.
- Created on developers.facebook.com: app **Stellara Wholesale Distributor** (ID 2193732497891414),
  in Stellara AI LLC's portfolio (ID 1577017544462864), one use case only, "Connect with customers
  through WhatsApp"; Meta added Facebook Login for Business with it by itself. Integration type
  **Become a Partner** (Tech Provider); Step 2, production setup, is "not required for partners" and
  was skipped (Stellara sends nothing; each business's messages go through Votel).
- A free test number came with it: +1 555 636-4436, phone number ID 1517619408101560, Messaging
  account ID 1021339153767246. Meta now calls the account templates live on the **Messaging
  account**, apart from the WhatsApp account; access to one does not give the other.
- Stellara AI LLC's business verification submitted the same day: "We couldn't find your
  business", so documents (New York Articles of Organization, under Meta's "Certificate/Articles of
  Incorporation") and a code by email. No DBA given: none is filed, and an unfiled one is refused.
- **Approved the same day** (Meta's page said 2 to 10 business days).
- Next: App Review for advanced access to
  `whatsapp_business_management` and `whatsapp_business_messaging` (app icon, privacy policy,
  category, a video of a template being created on the test account, a written use for each).
  Until then LAMO gets a stopgap key from its own portfolio.

**2026-12-10: LAMO's stopgap key, and where templates live**

- App **LAMO Templates (temporary)** in LAMO Distributor Corp's portfolio, WhatsApp use case only
  (Customize never opened, so no test number). System user **Stellara Templates** (Admin), given
  Full control of the app, LAMO's WhatsApp account and its Messaging account "LAMO Distributor Corp
  - Zernio". After assigning, the system user's page showed no assets until reloaded.
- Token: expiry Never, `whatsapp_business_management` only. Meta's form ticked four by default
  (`manage_app_solution`, `whatsapp_business_manage_events`, `whatsapp_business_management`,
  `whatsapp_business_messaging`); three were unticked, so the key cannot send. Without
  `business_management` it cannot list the portfolio's accounts (error 200), which the script does
  not need.
- **Templates live on the Messaging account.** `GET /{id}/message_templates` on the WhatsApp
  account's ID (1477705694490969) answered "This API is not supported for this WhatsApp Business
  Account" (code 100, subcode 2388339); on the Messaging account's ID (1158088183437678) it listed
  them. Verified through Graph v25.0.
- LAMO's account already held 25 approved entries: the 10 the register listed, plus
  `order_confirmed_invoice` and `order_delivered` (both languages, with the invoice attached) and an
  older English-only `order_confirmed`. The drafts and the register were brought in line.
- Saving the token: the Keychain's prompt (`-w` alone) lost the paste in VS Code's terminal, and a
  later `"$(pbpaste)"` saved the command itself, still on the clipboard. Fix: copy the token, type
  the command, check it starts `EAA` (about 200 characters).

**2026-12-10: batch 1 and the bold-first-line pattern through Meta's API**

- Batch 1 (16 templates, both languages) was submitted and all 32 entries approved within about
  half an hour, as Utility.
- Meta refused a template "too many variables for its length" (code 100) when the "Tap … below"
  line was dropped and four or five blanks sat in two short lines. With the line back, the densest
  (five blanks) was accepted. Keep that line.
- Editing works through `POST /{template id}` with all the parts (`scripts/meta-templates.ts
  edit`); the template goes back into review. Only approved, rejected or paused ones can be edited.
- A template the app sends is never edited in place when its blanks move: the new wording goes in
  under a new name (`_v2`) and the app switches once Meta approves it.

## Clean procedure

*(Written once the first business is through; until then see the lessons above.)*

Last checked: 2026-12-10 (Stellara's Meta app created and verified; LAMO's stopgap key works; templates live on the Messaging account)
