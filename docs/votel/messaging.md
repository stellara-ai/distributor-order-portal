# Texting, WhatsApp and receiving email

How a business's own sub-account texts, uses WhatsApp and receives email. Verified 2026-12-01 in the
help docs and on screen unless marked UNVERIFIED.

## Sources

- https://docs.stellaralegal.com/docs/phone/10dlc-registration/
- https://docs.stellaralegal.com/docs/conversations/messaging-channels/
- https://docs.stellaralegal.com/docs/faq/how-do-i-get-inbound-email-into-the-platform-and-should-i-turn-on-receiving-for/
- https://docs.stellaralegal.com/docs/faq/can-emails-i-receive-in-the-platform-be-forwarded-to-another-email-address/
- MCP `get_sms_registration_status` (read-only) shows each account's brands, campaigns and their state.

## Texting (10DLC)

- Each business registers its own brand and campaign ("plan") from its own sub-account: Settings →
  Phone → SMS/10DLC → Create your brand. A number cannot text US phones until both are approved.
- The flow has five steps, saved as a draft as it goes: Company Info, Brand Address, Use Case, User
  Consent, Checkout. Checkout charges the fees to the sub-account's wallet.
- Company Info needs the legal name as registered, a DBA, a live website showing the name, the legal
  form and the EIN. The website must not use "lead(s)", "APR", "interest rate" or "SEO" as visible
  text, nor offer lead generation; carriers send such campaigns to a review of weeks.
- Use Case: volume "Low Volume Mixed" costs $1.50 a month for up to 2,000 texts a day; one to five
  use cases; Votel pre-writes samples for the chosen use cases, which must be replaced with real
  ones. Each sample ends with STOP wording; every link in a sample must equal the declared sample
  link and open a page with a clickable privacy link in its footer.
- User Consent: privacy URL (must say personal information is not sold or shared, and that mobile
  information is not shared with third parties for marketing), optional terms URL, how people opt in
  (a page with an SMS checkbox never ticked in advance), keywords and the opt-in, opt-out and help
  replies, each starting with the brand name.
- Votel states most approvals take 1 to 3 business days.
- Do not send a business's texts through another brand's campaign: texts must match the registered
  brand and use cases, and a flagged campaign stops for everyone on it.
- Phone numbers are bought in Settings → Phone → Buy Numbers; a new number shows "Configuring…" for
  texting until registration completes.

## WhatsApp

- Beta: Settings → Labs, turn on Social Inbox and WhatsApp Business; then Settings → Integrations →
  Social Media → Add Social Media Account → WhatsApp, and Meta's sign-up.
- A number can stay in the WhatsApp Business app (QR code, messages mirrored both ways) or be used
  only in Votel (it must not be active in any WhatsApp app when connected).
- UNVERIFIED: how Votel handles Meta's message templates for business-started messages.

## Receiving email

- Email is outbound only by default.
- Option 1, a copy: in the sender identity, copy its forwarding address and have the existing mail
  service forward to it.
- Option 2, Votel as the inbox: in the connected email domain, turn on "receive email on this
  domain" (off by default) and add the MX records it gives. They take over all inbound mail for the
  domain, so only for a domain with no other mail service. Mailboxes can then be created.
- Forwarding out: a workflow with the Inbound email trigger and a Send Email step.
- Verified 2026-12-01: the switch is under Settings → Integrations → Email Domains → the domain,
  "Receive email at @<domain>". It gives two MX records, `mxa.mailgun.org` and `mxb.mailgun.org`,
  priority 10; after adding them at the registrar, Check shows "2 of 2 found". The existing sending
  records (SPF, DKIM, DMARC) are unchanged and senders keep working.
- An inbox is created with the MCP `create_email_channel` (or Sender Identities); it receives once
  the MX records are in place, and nothing answers it unless an agent is bound to it.
- A user's own alerts (Settings → General → Notifications) include "New Message Received", by
  in-app, email or text. UNVERIFIED: whether the email alert carries the message itself.

Last checked: 2026-12-01
