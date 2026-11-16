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

**Sender identities in the agency account today**

- `hello@`, `support@` and one personal address at `stellarasystems.com`
- `newsletter@news.stellarasystems.com`
- The same set at `stellaralegal.com` and `news.stellaralegal.com`
- The account default sender is a `stellaralegal.com` address.

## How this app uses it

- **Sign-in codes:** Supabase's Send Email hook calls an Edge Function, which calls the endpoint above through an `EmailSender` interface. The provider is one swappable file.
- **Test sender:** `support@stellarasystems.com`, set explicitly on the template.
- **Production sender:** a subdomain used only for sign-in and order email, so marketing complaints cannot slow login codes. Not connected yet.
- **Do not use** the `news.` subdomains; they are newsletter senders.
- **Sync (later phase):** one-way, app to Votel. Contacts tagged by client and location; order events with items and quantities; a link to the invoice PDF. Votel never writes orders or invoices back.

## Discrepancies

- Several `stellarasystems.com` senders show the display name "Stellara Legal". Likely a leftover setting. Not changed.

## UNVERIFIED

- How the send endpoint chooses the sender when the template does not set one.
- Whether the recipient must already exist as a contact.
- Whether a contact who unsubscribed from marketing still receives API-sent email. If not, Votel cannot be used for sign-in codes.
- Time from API call to delivery.
- The account's API host address.

Checks for these are in the stage-two test prompt (see `docs/hosting-test.md`).

Last checked: 2026-11-15
