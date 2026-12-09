# Onboarding runbook

The clean way to set up a new distributor, step by step, for a session between Stellara's owner and
Claude. Each step names who does it:

- **Claude**: done in the session with its tools (Votel and Supabase connections, Playwright, the
  repository). Claude runs Votel's `whoami` before any write and says which account it acts in.
- **Stellara**: Stellara's owner. Their own sign-ins, secrets typed by them, approvals of every
  write to Supabase, Votel or the registrar, every Votel publish, send or switch-on, and "ship it".
- **Business**: the business's owner. Their identity, legal facts, money and accounts.

The why behind each step, and what went wrong the first time, is in `onboarding-a-business.md`
(the section is named on each step). WhatsApp's own lessons are in `votel/whatsapp.md`. When a step
here changes, change it there too.

Plan on two sessions: one for setup (about 3 hours with the business's files ready), and one after
approvals (texting, WhatsApp, go-live).

---

## 1. Intake: ask the business (Stellara asks, Claude records)

| Ask | Used for |
|---|---|
| Legal name exactly as registered, legal form, EIN, registered address | Texting registration; invoices. Claude can find these on the state's public business register (Florida: Sunbiz) |
| The contact person: name, email, mobile | Votel sub-account owner; Meta |
| Domain and who controls its DNS (registrar login or delegate access) | Email sending, receiving, the portal's address |
| **Does the business have its own website, and does its inquiry form need text messages?** | Step 7 |
| Is any number we would use someone's personal WhatsApp? | Step 8: never connect a personal number |
| Does the owner have a personal Facebook profile? | Step 8: Meta needs a real person's profile |
| Logo, wordmark, app icon, colors | Branding |
| Products (codes, units, Spanish names, prices), clients, locations, who orders, last invoices and the last invoice number | Import |
| Delivery days, times and cutoff; printers' email addresses | Settings |

**Business documents** (the Articles of Incorporation, the IRS letter with the EIN): **Stellara**
keeps them in the client's folder on Stellara's shared drive (`Clients / <Business> / Legal`, shared
with the business's owner), never in the repository. In Florida the Articles are free on Sunbiz under
Document Images (click the first filing; automated downloads are refused). They are uploaded only when
Meta's business verification or the carriers ask for them.

Done when: every row has an answer or a named gap.

---

## 2. Votel sub-account (`onboarding-a-business.md` §2)

1. **Stellara**: create the sub-account in the agency, owned by the contact person.
2. **Claude**: apply the snapshot **Distribution · Order Portal** to it (`apply_snapshot`), then read
   back that every agent arrived (`list_snapshots`, `list_ai_agents` in the sub-account). Move every
   agent of the product into the **Distribution** folder (`update_ai_agent`, `folder_name`); the apply
   does not always keep it.
3. **Stellara**: add the sub-account's MCP connection to the session, so Claude can work inside it.
4. **Stellara**: make an Admin API key in the sub-account and save it as the business's own key
   (step 5b).
5. **Business** (only on a paid plan): funds in the wallet. On the internal plan none were needed.

Done when: the sub-account shows the package's agents, and Claude's `whoami` there names it.

---

## 3. Domain: email sending, receiving, the portal's address (§3, §8)

1. **Claude**: connect the root domain as an email domain; list the DNS records it needs (sending:
   SPF, DKIM; receiving: two MX records, only if the domain has no other mail service).
2. **Stellara** approves, then **Claude** adds them at the registrar (delegate access) and checks
   them in Votel ("found").
3. **Claude**: create the senders `portal@<domain>` and the inbox `support@<domain>`.
4. **Claude**: create the website "<Business> Portal", add `portal.<domain>`, give the CNAME to add
   (same approval as 2), and record the host in `business_domains` (shown first; Stellara approves).
5. **Stellara**: keep the site's storage password in the Mac Keychain
   (`<business>-portal-storage`).

Done when: a test email from the app arrives from `portal@`, a test email to `support@` lands in
Votel, and `portal.<domain>` opens.

Not per business yet: the reply-to address is one Supabase secret (`VOTEL_REPLY_TO`) for every
business. Make it a business setting before the second business goes live.

---

## 4. Support inbox (§8)

1. **Claude**: in the sub-account's copy of **Distribution · Support inbox · Order Portal**, set the
   trigger channel and the copy's sender to `support@<domain>`, the copy's recipient to the
   business's own address, the acknowledgment's words to the business's name.
2. **Stellara**: approves switching the agent on; **Claude** switches it on.
3. **Stellara**: sends a test email to `support@` from an outside address.

Done when: the sender gets one acknowledgment in English and Spanish, and the business gets a copy
with sender, subject and text.

---

## 5. The business in the app (§4)

1. **Claude**: create the business and its settings (Stellara-only tool until resale).
2. **Claude**: run the import with `--check`, show the flagged rows, then `--apply` on Stellara's word.
3. **Claude** with **Stellara**: Negocio in order: Datos, Marca, Facturas (numbering continues after
   the last invoice), Entregas, Usuarios, Roles, Clientes, Rutas, Productos, Precios, Impresoras.
4. **Business**: invite the office and the customers' people.

Done when: an office person and a customer can sign in and place a test order on staging.

---

## 5b. Keys and accounts

Each business has its own keys, kept in Supabase Vault under its name. Nobody sees a key once it is
saved: the app reads it on the server, and the audit log records that it changed, never its value.
A business with no key of its own uses Stellara's (the project's Supabase secret), so nothing stops
while a key is missing; the business's own key is what puts the cost on its own bill.

| Key | What it does | Who pays | Where to get it | Without it |
|---|---|---|---|---|
| `votel_api_key` | Sends the business's email (sign-in codes, notices, invoices to printers) and, later, its texts and WhatsApp | The business, through its Votel sub-account | Votel sub-account → Settings → API keys → Admin key (step 2) | Stellara's Votel key is used |
| `google_places_key` | Finds and checks addresses when the office adds a client or a location | The business: Google bills its card, usually a few dollars a month | Google Cloud → a project of the business's own, billed to its card → turn on Places API (New) and Address Validation API → Credentials → API key, limited to those two APIs | Stellara's Google key is used, on Stellara's bill |
| `votel_webhook_secret` | Proves that an incoming text or WhatsApp message really comes from Votel (orders by text) | Nobody: it is a password, not a service | Votel → the inbound-message workflow's webhook (plan step 4) | Incoming messages are refused |

The sending details are not keys and are set with the business (`business_messaging`): the address
email comes from, its name, the reply-to address and the texting number.

1. **Business**: makes the accounts and adds its card (Google Cloud, Votel wallet if on a paid plan).
2. **Stellara**: creates each key and types it into `scripts/set-business-secret.sh <business id>
   <kind>`, which hides it as it is typed and sends it straight to Vault. Never pasted to Claude.
3. **Claude**: confirms which keys the business has (`business_secrets_present`), never their values.

4. **Claude**: records every billing account and payment method the business set up (Google Cloud,
   Meta, Votel) in `billing-register.md`, and updates it whenever one changes.

Done when: `business_secrets_present` shows the business's own Votel and Google keys, and
`billing-register.md` has a row for each service it pays for.

---

## 6. Texting registration, 10DLC (§6)

These must be live first: the Privacy page's texting clause and `portal.<domain>/sms` (both serve
every business already), the Avisos switches, and step 7 if the website has a form.

1. **Stellara**: buy a local number in the sub-account (Settings → Phone → Buy Numbers); Claude can
   search available numbers first.
2. **Claude** (Playwright, in the sub-account): fill steps 1 to 4 of Settings → Phone → SMS/10DLC →
   Create your brand, from the intake: legal name, EIN, legal form; industry; support email
   `support@<domain>` and the texting number; Low Volume Mixed with the five use cases; one real
   sample per use case naming the business and ending with STOP; the Privacy and Terms addresses;
   the opt-in description.
3. **Claude**: before Checkout, reread the opt-in description against the live pages, word for word
   (the business's name as the pages show it; switches called switches; every place people opt in).
4. **Business** (or Stellara for them): tick the charge agreement and press **Create Plan**.
5. **Claude**: read the billing log (`query_activity_logs`, `balance_activity`) and the status
   (`get_sms_registration_status`); record both in the onboarding guide.

Done when: brand and campaign show "in review". Ask Votel support if the platform's own review
passes 2 business days.

---

## 7. The business's own website (§6b; skip if it has no form)

1. **Claude**: add the form builder's `sms_opt_in` element after the phone field (business name, the
   campaign's kinds of texts, the texting number as help line, Privacy and Terms addresses). It is
   live at once on a published form: **Stellara** approves first.
2. **Claude**: in the sub-account's copy of the services agent's **Website inquiry** workflow, check
   the field names against the business's form, set the sender to `support@<domain>` and the
   recipient to the business's address; **Stellara** approves switching it on.
3. **Stellara**: send one inquiry from the website.

Done when: the box shows unticked on the live site, and the inquiry email arrives with the answers
in words and a working "Reply to" button.

---

## 8. WhatsApp (`votel/whatsapp.md`)

Never a personal number; never a Facebook profile made up for the business.

1. **Business**: create the Meta business portfolio with their own Facebook profile and add Stellara
   as admin with full access (Spanish steps in `votel/whatsapp.md`). Once the second client is
   onboarded, Stellara has its own portfolio ("Stellara AI") instead, and each business adds it as a
   **partner** on its WhatsApp account and Page (the asset's Assign partner), so Stellara's team
   manages every client from one place without being invited personally into each one.
2. **Claude**, from Stellara's own session: complete Business info (legal name as registered,
   address, phone, EIN, website) and create a Facebook Page in the portfolio.
3. **Business**: business verification from their own Facebook session (Security Center → Start
   verification), uploading their own ID; an iPhone photo is HEIC, convert it to JPG. Then wait a
   day. LAMO's WhatsApp, connected minutes after the portfolio was created, was disabled at once.
4. **Claude**: open Settings → Integrations → Social Media → Add Social Media Account → WhatsApp in
   the sub-account, choose **use only in Votel** for the texting number (no Labs switch is needed);
   untick both optional data-sharing boxes on Meta's review screen.
5. **Stellara**: sign in to Meta with their own Facebook when its window opens, pick the business's
   portfolio; Claude reads the code sent to the number in Votel's message log.
6. **Stellara**: send a WhatsApp to the number from a phone. Never reply from the inbox to a number
   that has not written in.

Done when: that message lands in the sub-account's Conversations. Automatic notices wait on
templates Meta approves and on a way to send them (open question to Votel support).

---

## 9. Go-live (§10)

0. **Claude**: the product's checks before the first go-live in §10 are done (CI green, error alerts,
   backups and a restore, the ordering screen).
1. **Claude**: production Supabase project, migrations, import again with the latest invoices,
   numbering after the last real invoice; no test people or test printers. Each write shown first.
2. **Business**: confirms delivery hours and how long records are kept.
3. **Stellara**: "ship it"; Claude builds, uploads and purges.

Done when: the business's first real order is placed by a customer.

Last checked: 2026-12-01 (LAMO Distributor, steps 1 to 7 done; 8 waiting on the portfolio)
