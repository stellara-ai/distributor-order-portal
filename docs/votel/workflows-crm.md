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

## UNVERIFIED

- How the send endpoint chooses the sender when the template does not set one.
- Whether the recipient must already exist as a contact.
- Whether a contact who unsubscribed from marketing still receives API-sent email. If not, Votel cannot be used for sign-in codes.
- Time from API call to delivery.

Checks for these are in the stage-two test prompt (see `docs/hosting-test.md`).

Last checked: 2026-11-25
