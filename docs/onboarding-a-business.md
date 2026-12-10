# Onboarding a new business

Everything a new distributor needs before its customers can order, in the order it is done, learned
from setting up LAMO Distributor (2026-11 to 2026-12). Each step says who does it, what it needs, and
LAMO's state. Steps marked **owner** need the owner's own sign-in, keys, money or approval; the
assistant prepares everything around them.

The clean step-by-step for a session, with who does each step, is `onboarding-runbook.md`; this
guide keeps the reasons and LAMO's history.

Later, the setup guide in the app (roadmap D) walks the business itself through steps 6 and 7.

---

## 0. Already in place, once for every business (Stellara)

| Piece | Where | Notes |
|---|---|---|
| Supabase project | `muxifcsxzmblilooptbx` (staging) | One project serves every business; each row carries `business_id`. Go-live uses a fresh production project (step 10). |
| Google Cloud project "Order Portal" | `order-portal-516402`, Stellara's Google account | One API key, "Order Portal server (Places)", restricted to Places API (New) and Address Validation, kept as the Supabase secret `GOOGLE_PLACES_KEY`. Daily caps in the database keep all businesses inside Google's free amounts (300 suggestions, 300 picks, 160 checks a day). Nothing per business. |
| Votel agency account | Stellara (Kerwin Londono) | Holds the snapshot **Distribution · Order Portal** (the product photo agent and every later service workflow), built and changed only here. |
| Terms of Use and Privacy Policy | `/legal/terms.html`, `/legal/privacy.html` on each portal | The business is the operator ("we"); its name and support address come from `LEGAL_BUSINESS_NAME` and `LEGAL_CONTACT_EMAIL` in its build settings, and the build stops without them. The software provider is unnamed. Same wording for every business. LAMO: LAMO Distributor Corp, support@lamodistributor.com (2026-12-03, rewritten for the texting campaign; earlier version approved by the owner's lawyer 2026-12-01). |

---

## 1. Gather from the business

| What | Why | Where LAMO's came from |
|---|---|---|
| Legal name, exactly as registered | 10DLC brand; must match the IRS record | Florida Sunbiz: **LAMO DISTRIBUTOR CORP.** (with the period) |
| EIN and legal form | 10DLC brand | Sunbiz lists the FEI/EIN on a Florida corporation's public record (search.sunbiz.org, by entity name). LAMO: Florida Profit Corporation, so "Private company" |
| Registered address | 10DLC brand; invoices | Sunbiz "Principal Address" |
| Owner or contact person, email and phone | Votel sub-account, GoDaddy, 10DLC contact | Olga Martinez |
| Website, live and showing the business's name | 10DLC (carriers open it) | lamodistributor.com. Must not use the words "lead(s)", "APR", "interest rate", "SEO" as visible text |
| **Does the business have its own website, and does its inquiry form need text messages?** | If yes, its form gets the carriers' opt-in box and its inquiries an email to the office (section 6b). The same number and campaign cover it: answering an inquiry is Customer Care | lamodistributor.com, hosted in Votel, with one form, "Request a wholesale account" |
| Domain registrar access | DNS for the portal and email | GoDaddy, by **delegate access** to Olga's account |
| Logo, wordmark, app icon, colors | Branding (Negocio → Marca) | Supplied, then set in the app |
| Product list with item codes, units, Spanish names, prices | Import | Spreadsheets in `inputs/` (never committed) |
| Clients, their locations and who orders at each | Import and Clientes | Order sheets and invoices |
| Past invoices and the last invoice number | Import; numbering continues after it | Three months of invoices |
| Delivery days, times and cutoff | Entregas | Asked |
| Printers' email addresses | Impresoras (printing by email) | Brother printer |

---

## 2. Votel sub-account (owner, in the agency account)

1. Create the sub-account for the business, owned by its contact person.
2. **Apply the snapshot** "Distribution · Order Portal", so the business has its own copy of every
   service workflow (product photos today) and pays for its own use.
3. **Add funds** to the sub-account's wallet. Image generation, texting and the 10DLC fees are paid
   from it. Votel shows "needs funds" across the top until then.
4. Make an **API key** in the sub-account with the Admin role. The owner types it into Supabase's
   secrets for the email sender (never pasted into a chat).

LAMO: done; account `7d0a8255…` (shown as Olga Martinez). Wallet: **needs funds** (2026-12-01).

---

## 3. Domain, email sending and hosting

**Email sending** (sign-in codes and notices come from the business's own domain)

1. In the sub-account, connect the business's root domain as an email domain and add the records it
   gives at the registrar (SPF `include:mailgun.org`, DKIM and the rest).
2. Create the sender **`portal@<domain>`**, named as the business, with a reply-to the office reads.
   Nothing arrives at `portal@`. The app's emails carry the reply-to from the Supabase secret
   `VOTEL_REPLY_TO`; LAMO's is `support@lamodistributor.com` since 2026-12-01, so replies land in the
   Votel inbox (step 8). That secret serves every business in the project: before a second business,
   the reply-to has to become each business's own setting.
3. **Turn on the production send** (since 2026-12-04). Find the sender's channel id (the MCP
   `list_channels`, email) and put it in the business's `business_messaging.provider_settings` as
   `email_channel_id`, with `email_route` `messaging` and `email_channel_attaches` `true`. The app then
   sends by Votel's `/api/messaging/send` first, with the workflow and the test send behind it. Check
   with one sign-in code to a test address: it arrives formatted and shows in Votel's message log.
   LAMO: done 2026-12-04, attachments checked with a print to the Test Printer.
4. **Links in email go through Votel's tracking host** (`app.stellarasystems.com/e/c/…`), whatever the
   business does. A click-tracking domain (`click.<domain>`, CNAME to `iclickgo.com`) was tried for
   LAMO on 2026-12-04 and changes only Votel's campaign short links, not email links: skip it for
   this. On screen it is in the sub-account, left menu Acquisition → Tracking → Domains tab. Open with Votel support (2026-12-04): turning tracking off for transactional email.

**The portal's address**

1. In the sub-account: Websites, New Website, named "<Business> Portal", storage region NY.
2. Add the custom domain **`portal.<domain>`**; add the CNAME Votel shows at the registrar.
3. Record the host in the database (`business_domains`): notices link to it and the app's install
   name comes from it.
4. Keep the site's storage password in the owner's Mac Keychain (service `<business>-portal-storage`);
   `scripts/upload-dist.sh` reads it from there.
5. Every upload also puts a copy of `index.html` at `bunnycdn_errors/404.html`, so inner pages load.

LAMO: all done 2026-11-25 (`portal@lamodistributor.com`, portal.lamodistributor.com, site
`8c1cb879…`).

**Receiving email** (a support address the business answers): see step 8.

---

## 4. The business in the app

1. Create the business and its settings (one Stellara tool until the first resale).
2. **Import** its records: `node --experimental-transform-types scripts/import-business.ts inputs
   --check`, then `--apply` (safe to run again). Anything unclear comes in flagged for the office.
3. Negocio, in order: Datos, Marca, Facturas (numbering continues after the last invoice), Entregas,
   Usuarios (the office), Roles, Clientes (each client, locations, people; price list), Rutas,
   Productos (item codes; 38 of LAMO's still lack one), Precios, Impresoras.
4. Invite the office and the customers' people; they sign in by emailed code.

LAMO: done on staging; test people and a Test Printer exist only there (step 10).

---

## 5. Product photos (optional)

Generated through the snapshot's photo workflow in the business's own sub-account, about $0.25 each,
paid from its wallet. Products without a photo can be generated from Productos.

---

## 6. Texting: phone number and 10DLC registration (owner submits and pays)

US carriers block texts from numbers whose business is not registered. Register **the business's
own brand** from its own sub-account; never send its customers' texts through Stellara's campaign
(carriers can suspend a campaign whose texts don't match its brand, which would stop texting for
every business on it).

**Before submitting, these must exist** (carriers open the pages while vetting):

- [x] The Privacy page carries the carriers' texting clause: no mobile information is shared with
      third parties or affiliates for marketing or promotional purposes, and texting opt-in data and
      consent are not shared with any third party. *(In `public/legal/privacy.html`, both languages,
      2026-12-01; the same page serves every business.)*
- [x] A public opt-in page, `portal.<domain>/sms`: mobile number, a checkbox **not ticked in
      advance** for order texts, a **separate** unticked one for marketing, and Privacy and Terms
      links. *(Live 2026-12-01; it takes the business's name and brand from the address it is
      opened at, so nothing is set up per business.)*
- [x] The same choice in the app: switches under Avisos, and a one-time card on a customer's first
      screen with the number the office keeps for them filled in. *(Live 2026-12-01.)*
- [ ] If the business's own website has a form asking for a phone number, its opt-in box
      (section 6b). Carriers reject a campaign whose website collects numbers with no consent words.
- [ ] Money for the fees, unless the plan covers them. Checkout *shows* $9 ($4.50 brand
      registration, $4.50 for the plan's first 3 months), then $1.50 a month and $15 per carrier
      review. On the "Internal – Free (All Features)" plan LAMO was billed **$0.00** for both brand
      and campaign registration on submitting (Balance Activity, 2026-12-01 21:52 ET), with an
      empty wallet. Whether the $15 carrier review is also $0 is not yet known. The sub-account's
      wallet cannot take a card while the agency is signed in as it.

**Steps** (Votel: Settings → Phone)

1. **Buy a number** (Buy Numbers), local to the business. LAMO: **+1 786-744-7928**, routed to Olga.
2. **SMS/10DLC → Create your brand.** Five steps, saved as a draft as you go:
   1. *Company Info:* legal name exactly as registered; DBA (the name customers know); website;
      legal form; EIN.
   2. *Brand Address:* industry (LAMO: **Retail and Consumer Products**; not Transportation or
      Logistics, which reads as a shipping company); contact; support email and phone (use the new
      texting number, which someone answers); registered address.
   3. *Use Case:* plan name; **Low Volume Mixed** ($1.50 a month, up to 2,000 texts a day); up to five
      use cases (LAMO: 2FA, Account Notification, Delivery Notification, Marketing, Customer Care);
      one sample message per use case, each with "Reply STOP to opt out"; links only to the
      portal's address, exactly as written in the samples.
   4. *User Consent:* Privacy and Terms URLs; how people opt in (the `/sms` page and Avisos, unticked
      boxes, marketing separate, texting START); keywords (opt in `START,YES,UNSTOP`; opt out
      `STOP,STOPALL,UNSUBSCRIBE,CANCEL,END,QUIT`; help `HELP,INFO`); the opt-in, opt-out and help
      replies, each starting with the brand name.
   5. *Checkout:* tick the charge agreement, then Create Plan. **Owner submits.** After step 4,
      reread the opt-in description against the live pages: reviewers compare them word for word.
3. Approval: first Votel's own compliance review, then the carriers; Votel says most take 1 to 3
   business days. Ask Votel support if the compliance review passes 2 business days. Then link the number to the plan and send a test text.

LAMO: number bought; brand and plan drafted through step 4 (2026-12-01); the items above done,
including the website form. **Submitted 2026-12-02** (billed $0.00 on the internal plan, though Checkout showed $9); brand and campaign "LAMO order
and delivery notices" in Votel's compliance review, not yet sent to the carriers.

## 6b. The business's own website: opt-in box and inquiry email (only if it has a form)

Ask at the start (section 1). Skip this section when the business has no website form.

1. **Opt-in box on the form** (the form's sub-account). Add the form builder's **A2P 10DLC opt-in**
   element (`sms_opt_in`) right after the phone field: business name, every kind of text the
   campaign sends, the help number (the texting number, written `(786) 744-7928`), and the portal's
   Privacy and Terms addresses. It is optional and unticked by design, and the change is live on a
   published form at once. A ticked box sets the contact's `sms_opted_in`.
   Votel's `edit_customer_form` does the same but needs a submitted 10DLC registration's id; before
   submitting, add the element yourself.
2. **Inquiry email** (agency account, then pushed). The services agent's "Website inquiry" workflow:
   form trigger (any form), a step that turns the form's option codes into words, and an email to
   the office with a "Reply to" button, since Votel's email step cannot set a reply-to address.
   - Its template names LAMO's form fields (`custom_where_do_you_serve_food` and the others) and
     LAMO's Gmail. A business whose form has other questions needs those changed in its copy.
   - After the push, in the sub-account's copy: set the sender (`support@<domain>`), check the
     recipient, then switch the workflow on. The agency's own copy stays off: on any form it would
     fire for the agency's forms.
   - Test with one real inquiry from the website; the run shows in Activity → Agent runs, the email
     in Messages.

LAMO: box added and inquiry email live (2026-12-01); the first version tested with a real inquiry, the words for the codes checked in a dry run.

---

## 7. WhatsApp (owner)

1. No Labs switch is needed any more (checked 2026-12-01; Votel's help still says Settings → Labs).
2. Settings → Integrations → Social Media → Add Social Media Account → WhatsApp.
3. Choose whether the number stays in the WhatsApp Business app too (scan a QR code from the phone),
   or is used only in Votel (it must not be active in any WhatsApp app).
4. Complete Meta's sign-up: a Meta Business account and business verification.
5. Business-started messages (notices, reminders) need templates Meta approves; Votel sends them
   (verified 2026-12-03, `docs/votel/whatsapp.md`).
6. Give Stellara access to the business's WhatsApp account and its Messaging account (both), so
   Stellara's Meta app ("Stellara Wholesale Distributor", once Meta grants it advanced access) can
   create the templates. Until then, a stopgap key made in the business's own portfolio (steps in
   `docs/votel/whatsapp-template-drafts.md`). Templates live on the **Messaging account**: its ID,
   not the WhatsApp account's, goes in the Keychain as `meta-waba-<key>`.
7. Push the templates: `scripts/meta-templates.ts submit batch1 --business <key> --host <its app
   address> --yes`, from the one set of drafts (`docs/votel/whatsapp-template-drafts.md`); then
   `status` until Meta approves each. Run `status` first: a template already in the account under
   the same name is skipped, so compare its wording with the draft.

LAMO: stopgap key and Messaging account ID saved 2026-12-10; 12 templates approved, the rest waiting
for the owner's approval of the wording.

A business on the base package may use Stellara's own WhatsApp number until it has its own; its
customers then see "Stellara" as the sender.

LAMO: started 2026-12-01 with the texting number, Votel only; lessons in `docs/votel/whatsapp.md`.
The portfolio is created by the business's owner with their own real Facebook profile, never a
profile made up for the business.

---

## 8. A support email address (owner approves DNS)

A business domain with no mail service receives nothing (LAMO's had no MX record). Votel becomes the
inbox:

1. In the sub-account: Settings → Integrations → **Email Domains** → open the domain → turn on
   **"Receive email at @<domain>"** (off by default). Votel then lists two MX records,
   `@ MX mxa.mailgun.org` and `@ MX mxb.mailgun.org`, both priority 10. They take over all incoming
   mail for the domain, so only for a domain with no other email service.
2. At the registrar (GoDaddy: domain → DNS → Add New Record → MX, Name `@`, Priority `10`, then
   "Add More Records" for the second, then **Save All Records**). Nothing else changes: the SPF,
   DKIM and DMARC records that let the app send stay as they are. Back in Votel, **Check** shows
   "2 of 2 found".
3. Create the inbox **`support@<domain>`** (Sender Identities, or the MCP `create_email_channel`),
   sender name the business's. Mail to it lands in Votel's Conversations with texts and WhatsApp.
   Nothing answers it automatically unless an agent is bound to it.
4. To reach the owner's own inbox: the snapshot's agent **"Distribution · Support inbox · Order
   Portal"** answers each email to support@ with a fixed acknowledgment in English and Spanish and
   emails the owner a copy (sender, subject, the first 500 characters; the whole email stays in
   Conversations). After the snapshot reaches the sub-account, in its copy of the agent's workflow
   set the trigger's channel and the copy's sender to `support@<domain>`, the copy's recipient to the
   owner's address, and the acknowledgment's wording to the business's; then switch the agent on
   (owner approves). Verified for LAMO 2026-12-01: one acknowledgment email to the sender (closing line inside it), and the owner's copy with sender, subject and text. Votel's own "New Message Received" email alert did not arrive in a test.
5. Use `support@` as the 10DLC support email and in the texting help reply. Keep `orders@` separate:
   it is read as orders when ordering by email is built.

GoDaddy offers no free forwarding; it sells email plans. ImprovMX is a free alternative if Votel is
not wanted.

LAMO: receiving on, both MX records added and found, `support@lamodistributor.com` created and a
test email received (2026-12-01). Olga's Votel alerts email her at her Gmail for every new message,
sent always, not only while away (Settings → General → Notifications; the MCP
`update_notification_preferences`). The 10DLC support email and help reply use support@.

---

## 9. Sign in with Google (later)

In the same Google Cloud project: configure the OAuth consent screen (app name, support email, the
portal's domain), create an OAuth client for Supabase Auth's Google provider, and publish the app for
outside users. Not started.

---

## 10. Go-live

**Before the first business goes live (once, for the product; added 2026-12-08):**

- The customer's ordering screen finished and tried by the owner on a phone.
- CI green on `main`: lint, type check, tests and build. It failed unnoticed from 2026-11-26 to
  2026-12-08, so the last commit's run is checked before every "ship it".
- Error alerts on (task 1.5): an error in the browser or an Edge Function reaches the tracker, and a
  notification that keeps failing or sits unsent tells Stellara. Checked by a test error that arrives.
- Backups on and one restore done; `docs/runbook.md` covers deploy, roll back, restore and rotating a
  key (task 1.33).
- The Playwright suite (office, delivery person, customer) runs against staging once Olga is testing
  there; it waits on the owner's yes for the dependency.

**For each business:**

1. A fresh production Supabase project; migrations replayed; the import run again with the invoices
   since the first import.
2. Invoice numbering continues after the business's last real invoice.
3. Leave out the test people and the Test Printer.
4. Confirm the business's real delivery hours and how long records are kept.
