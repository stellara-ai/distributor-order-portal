# Votel: email, CRM and sync

## Purpose

How this app uses Votel for sending email and, later, for contacts, events and campaigns.

## Sources

- https://docs.stellaralegal.com/docs/api/send-email-api-emails-send-post/
- https://docs.stellaralegal.com/docs/integrations/sender-identities/
- https://docs.stellaralegal.com/docs/faq/how-do-i-connect-my-email-domain-so-i-can-send-email-from-the-platform/
- API schema from `get_api_reference` for `POST /api/emails/send`

## Verified procedure

**Send one email through the API**

- `POST {account API host}/api/emails/send`
- Auth: secret API key (`sk_...`) in the `X-API-Key` header
- JSON body:
  - `template_key` (string, required)
  - `recipient` (required): `email` (required), `name`
  - `variables` (object) to fill the template
  - `tenant_id` (string, optional)
- Sending always uses a saved template. Votel sends through its own mail servers; it does not hand out SMTP credentials for this.

**Checking an email domain (2026-11-25)**

- `check_domain_status` reports email as verified or not, with every record it needs and each one's state. It is read-only.
- Sending only needs SPF, DKIM and DMARC on the root domain, and no MX. Docs: connect the root domain, not a subdomain; a domain keeps one SPF record.
- A verified domain has no sender until one is created. `create_email_channel` creates it with the name recipients see. It also calls it an inbox, but without an MX record nothing arrives there, so set a reply-to address.
- LAMO: `lamodistributor.com` is verified and needs no DNS change. Its one sender, `portal@`, was created 2026-11-25, and sign-in codes sent from it arrived the same day, one timed by the owner at about 7 seconds.

**Sender identities in the agency account today**

- `hello@`, `support@` and one personal address at `stellarasystems.com`
- `newsletter@news.stellarasystems.com`
- The same set at `stellaralegal.com` and `news.stellaralegal.com`
- The account default sender is a `stellaralegal.com` address.

## How this app uses it

- **Sign-in codes:** Supabase's Send Email hook calls an Edge Function, which calls the endpoint above through an `EmailSender` interface. The provider is one swappable file.
- **Test sender:** `support@stellarasystems.com`, set explicitly on the template.
- **Production sender:** `portal@` on the business's own domain, for sign-in and order email. Marketing, if it comes, uses a `news.` subdomain and never that address (decided 2026-11-25). The docs advise connecting the root domain, not a subdomain, though the agency account has senders on `news.` subdomains: settle before any marketing.
- **Do not use** the `news.` subdomains; they are newsletter senders.
- **Sync (later phase):** one-way, app to Votel. Contacts tagged by client and location; order events with items and quantities; a link to the invoice PDF. Votel never writes orders or invoices back.

## Discrepancies

- Several `stellarasystems.com` senders show the display name "Stellara Legal". Likely a leftover setting. Not changed.

**API host (verified 2026-11-25)**

- The host is the agency's white-label app address, `https://app.stellarasystems.com`, for a sub-account too. The key is made inside the sub-account with the Admin role. Codes sent this way carried the sub-account's own sender.

**Sending a text: the number's ID (verified 2026-11-27)**

- `POST /api/sms/send` takes `from_phone_number_id` (the number's ID in Votel), `to_number` (E.164) and `text`; not the number itself (API reference, read 2026-11-27).
- The public API has no "list my numbers" call. `GET /api/sms/reporting/phone-number-performance?period=90d` lists every number of the key's account with its `phone_number_id`, including numbers that have never sent a text (run with an account key, 2026-11-27).
- A key acts in the account it was made in: to text from a number in a parent account, use a key made in that parent account.

**Attachments (verified 2026-11-25)**

- `POST /api/emails/test` takes `attachments`: an array of objects, each with a link Votel fetches. The format is not in the API reference. Objects with `url`, `filename`, `name` and `content_type` arrived attached under their file name; which keys it reads was not separated.
- The link was a signed one, good for 15 minutes, to a private file.

**Votel's production send for transactional email (verified 2026-12-04)**

- Votel support named `POST /api/messaging/send` (or the template send) as the production route for transactional email; `/api/emails/test` is for testing. Each transactional email is billed at $0.002 (Settings > Billing > Usage); the log showed $0.00 for the first.
- Body: `sender_type` `email`; `sender_identifier` the sending address's channel id (`list_channels`); `message_type` one of `transactional`, `marketing`, `notification`, `alert`, `otp`; `message_data` with `recipient`, `subject`, `content`, `html_content`, `sender`, `sender_name`. `priority` is an integer 1 to 5 in the schema; which is high is not stated.
- Votel sends `content` as the email and ignores `html_content` beside it: the first test arrived as bare text. With the built HTML in `content` it arrived formatted.
- Sent with `message_type` `otp` to a contact opted out of marketing email (`marketing_email`): delivered, from the business's own sender, in the same minute, and listed in the message log (provider Mailgun).
- `message_data.attachments`, as on the test send (objects with `url`, `filename`, `name`, `content_type`): Votel fetched the PDF from its signed link and it arrived attached and opened, 2026-12-04. The reference names neither attachments nor reply-to.
- Links are rewritten through the account's click-tracking address (`{app host}/e/c/…`), as in the workflow; the log counts clicks. No request field to turn this off is documented. Votel's FAQ: a click-tracking domain of the business's own (Click Tracking > Domains, usually a subdomain such as `click.` on its domain) replaces the white-label host in these links.
- **That domain does not change email links** (verified 2026-12-04): with `click.lamodistributor.com` verified, a notice sent after it still had its button rewritten to `{app host}/e/c/…`. Click Tracking's domain serves only its own short links (`/c/<slug>`). Email also gets open tracking (the log shows "opened"). Turning either off, or branding the email host, is asked of Votel support.
- The production send's `message_data` has no reply-to field, so the reply-to the test send carried (`VOTEL_REPLY_TO`) is not sent. UNVERIFIED: whether the sending channel's own settings give a reply-to; asked of Votel support 2026-12-04.

**Email routes compared (verified 2026-12-03)**

- `POST /api/emails/send` fills `variables` only in an unchanged built-in (system) template, and only when nested as the template expects (`{"auth": {"verification_code": "…"}}`). A custom template, or a built-in one whose subject or body was edited, comes out with every variable blank. `POST /api/email-templates/{template_key}/reset` restores an edited built-in template. These sends appear in the message log.
- `POST /api/emails/test` sends whatever subject and HTML the app passes, with attachments. Works, but leaves no trace in the message log, and its name suggests it is not meant for production (asked of Votel support; no answer yet).
- **A workflow with a webhook trigger and one email step** sends what the app passes, and is logged:
  - Trigger `webhook`; the app POSTs JSON to the trigger's URL. The URL is created only when the workflow is saved in the builder; after that `get_workflow_status` with the trigger's `step_id` shows it as `webhook_url`. Answers at once with "queued"; a run took under a minute from call to inbox.
  - Email step: `to` `{{trigger.payload.email}}`, `subject` `{{trigger.payload.subject}}`, `body` `{{trigger.payload.html}}`, `create_lead` false. The HTML the app sends arrives as formatted email (tables, colors, buttons), not escaped.
  - `attachments` `[{"id", "name": "{{trigger.payload.attachment_name}}", "type": "application/pdf", "url": "{{trigger.payload.attachment_url}}"}]`: Votel fetched the PDF from the link and attached it under that name.
  - Variables inside a link's `href`, in a body written in Votel, are filled too.
  - The run has no contact; the address comes from the payload, so nothing about the person is stored in Votel beyond the message log.
  - Every link is rewritten through the account's click-tracking address (`{app host}/e/c/…`), which then forwards to the real page. Recipients see the agency's host if they inspect a link. UNVERIFIED: whether a tracking domain on the business's own domain (`add_tracking_domain`) or a setting on the step removes this.
  - UNVERIFIED: whether a send without `attachment_url` fails while `attachments` is set on the step; whether two calls close together can run out of order (each call is a separate queued job).
- A global variable is one value for the whole account, so it cannot carry a per-person value such as a sign-in code: two sends at once would overwrite each other.

## UNVERIFIED

- How the send endpoint chooses the sender when the template does not set one.
- Whether the recipient must already exist as a contact.
- Whether a contact who unsubscribed from marketing still receives email sent by the workflow route. (The production send delivers to one, 2026-12-04.)
- Time from API call to delivery (about 7 seconds once for `/api/emails/test`; under a minute for the webhook workflow, 2026-12-03).

Checks for these are in the stage-two test prompt (see `docs/hosting-test.md`).

Last checked: 2026-12-04
