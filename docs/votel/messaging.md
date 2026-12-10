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

The full setup, with lessons and the clean procedure, is in `whatsapp.md`.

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



## Answering an inbox with a workflow (verified 2026-12-01)

- An "Inbound email" trigger makes a conversation workflow: it must open with a Conversation
  (talking) step and end with an End step, and both send their text to the sender as replies. A
  workflow that only forwards, without replying, is refused. Use the talking step as an
  acknowledgment and keep the End step's text short.
- The trigger's own values, from the editor's variable picker (Steps → Trigger (Inbound Email)):
  `{{node.trigger_email_inbound.from_email}}`, `.to_email`, `.subject`, `.body` (the first 500
  characters only), `.email_id`, `.channel_id`, `.lead_id`. `{{trigger.email.body}}` does not exist.
  An extract step reading the conversation picks up the agent's own reply, not the email.
- The dry-run test does not fill the trigger's node values from a test payload; a real email does.
- An agent that answers people is kept apart from a services agent that must never message anyone.
- A channel exists only in its own account: build the workflow in the agency account with the
  trigger channel and sender empty, push the snapshot, then set both in the sub-account's copy.
- A sub-account copy whose steps were edited after a push (here: its channels set) is kept as it is
  on the next push; a later change to the agency original must also be made in that copy (or Force
  Push, which would wipe its channels).
- An email sent with only a subject arrives with an empty body in Votel's message log, and the
  trigger's `body` is empty too.
- An inbound-email workflow cannot stay silent for automated senders (no-reply addresses, Meta's
  notification@facebookmail.com): the trigger has no sender filter, and while a decision step may go
  before the acknowledgment, every path of a conversation workflow must open with a Conversation
  step, which replies (tried in the agency template 2026-12-02, then undone). The acknowledgment to
  a no-reply address is harmless. Asked of Votel support: a sender filter on the inbound-email trigger.
- Votel's own alert "New Message Received" by email did not arrive for an email to a new inbox in a
  test (2026-12-01); a workflow copy is the dependable route.

## Website forms: opt-in box and an email per inquiry (verified 2026-12-01)

- The form builder has a carrier-approved opt-in element, `sms_opt_in`. It cannot be made required
  or ticked in advance, builds its own sentence from business name, message kinds and help number,
  links the Privacy (and Terms) addresses, and saves a tick to the contact's `sms_opted_in`. Adding
  it with `update_form_element` op `add` changes a published form at once.
- `edit_customer_form` sets up the same box, but only with a 10DLC brand or campaign id: before the
  registration is submitted there is none.
- A form trigger exposes the answers as contact fields; a dropdown saves its option **value** (a
  code such as `hospital_or_health_system`), not its label.
- `set_and_format_variables`: a `text` value is kept literally (a formula comes out as written); a
  `logic` value comes out as True or False; a `math` value evaluates `'A' if '{{x}}' == 'code' else
  'B'` and string concatenation and returns the text. Quote each `{{variable}}`, since it is pasted
  in without quotes. Outputs are read as `{{name}}`.
- The email step has no reply-to setting: Reply goes to the sending channel. Put a `mailto:` link
  to the contact in the body instead.
- A workflow is checked against the fields of the account it is built in: a template naming a
  sub-account's custom fields is refused in the agency until fields with the same keys exist there
  (created as plain text fields in the agency, 2026-12-01; they are not in the snapshot).
- The dry-run test fills `{{contact.*}}` from `trigger_payload.contact`, so a form workflow can be
  checked without a real submission; its report cuts long email bodies, so put the values to check
  in the subject for one run.
- Votel's form record and the message log show a sent inquiry within a minute; the email arrived
  in Gmail at once.

## Messages in and out for an app (spike, 2026-12-02)

Read from the public API reference (`get_api_reference`) and the workflow catalog; nothing sent yet.

- **Messages in: account webhooks, not workflows.** Each account can register endpoints under
  Settings → API / MCP → Webhooks, each with its own event list and signing secret (shown once). The
  event `message.received` covers every inbound message, with nothing sent back to the sender (unlike
  inbound-email and inbound-SMS workflows, which are conversation workflows and must reply).
  Deliveries are CloudEvents JSON: `id` (the dedupe key, same across retries), `type`, `time`,
  `accountid`, `data` (the record plus `references`: `lead_id`, `activity_id`, ...). Signed:
  `Webhook-Signature: v1,<base64 HMAC-SHA256(key, "<Webhook-Id>.<Webhook-Timestamp>.<raw body>")>`,
  key = the secret after `whsec_`, base64-decoded; refuse a timestamp more than 300 s off. Retried 8
  times over about 45 hours; at least once, unordered; answer 2xx fast and do the work afterwards.
  UNVERIFIED: the exact fields of `message.received` (channel, sender, text): check with the first
  real delivery. The outbound-webhooks API itself is not in the public reference, so endpoints are
  registered in the app's settings screen, once per sub-account.
- **Texts out:** `POST /api/sms/send` with `X-API-Key: sk_…`: `from_phone_number_id` (the number's
  id), `to_number` (E.164), `text`, optional `media_urls`, optional `webhook_url` for delivery status;
  answers `sms_log_id`, `message_id`, `status`, `cost`, `error`.
- **Links in API texts are shortened (verified 2026-12-09):** every link in a text sent through
  `POST /api/messaging/send` arrives as `https://app.stellarasystems.com/c/<id>` (the agency's
  white-label domain), which redirects through `iclickgo.com/c/<id>` to the original address with
  `click_id` and `visitor_id` added to the query. The part after `#` survives the redirect. Votel's
  help ("Does ... have trigger links or click tracking for SMS and email?") says every link is tracked
  and names no way to turn it off; the send API has no field for it. So a link's token belongs after
  `#`, never in the query, and the text shows a domain other than the business's own.
- **Texts out through the channel (verified 2026-12-09):** `POST /api/messaging/send` with
  `sender_type: sms`, `sender_identifier` the number's SMS channel id, `message_data` `recipient`
  (E.164), `content`, `sender` (the number). Arrived from the business's number. Answers 200 with
  `success`, `message_id`, `channel_used`, `provider_used`, `provider_message_id`, `status`
  (`queued`), `cost`, `error_message`, `sent_at`, `metadata`, `retry_after_seconds`; read `status`
  and `error_message`, as a 200 alone did not mean sent (the first try, before the number was on its
  campaign, answered 200 and left no trace). These texts do not show on the contact's timeline in
  Votel. A number with an approved campaign still sends nothing until, in Settings, Phone, it is
  switched from SMS disabled to that campaign. A phone may block a new number's first texts
  ("service not available") until the number is saved as a contact.
- **Any channel out:** `POST /api/messaging/send` with `sender_type` (`sms`, `whatsapp`, `email`, …),
  `sender_identifier` (channel id), `message_data` (typed per channel), `message_type`
  (`transactional`, `notification`, `marketing`, …), optional `send_at`. `WhatsAppMessageData` is
  not documented, but sends an approved template (verified 2026-12-03): `recipient` in digits with no
  `+`, `content`, `template_name`, `template_language`, `template_params`. Details in `whatsapp.md`.
  `GET /api/integrations/{id}/whatsapp/templates` lists the approved templates.
- **Inbound-SMS workflow trigger** (`sms_inbound`) exists, with sender, text, ids and keyword
  matching, but runs as a conversation workflow; WhatsApp has no inbound trigger of its own (it
  reaches an AI agent's channel). For an app, prefer the account webhook.
- Open with Votel support: the `message.received` fields; where STOP/START keywords are recorded.
  (Sending a WhatsApp template through `/api/messaging/send` was settled by a test, 2026-12-03.)
- Rechecked 2026-12-03 in the help docs and the API reference: still no fields for
  `WhatsAppMessageData` (the Send Message page lists only the email and SMS shapes) and none for
  `message.received`. STOP: built into every number, no automation needed; after STOP or END the
  platform refuses further messages to that person
  (https://docs.stellarasystems.com/docs/faq/do-i-need-to-build-an-automation-to-handle-stop-replies-to-my-text-messages/,
  https://docs.stellarasystems.com/docs/faq/do-i-have-to-include-opt-out-wording-like-reply-stop-in-my-text-messages/).
  An opt-out is kept on the contact as DND flags, per channel (calls, SMS, email, or all); once
  set, nothing goes out on that channel, and it is removed by hand when the person opts back in
  (https://docs.stellarasystems.com/docs/workflows/dnd-opt-out-node/).
  UNVERIFIED: how an app learns of an opt-out. Votel's AI assistant (2026-12-03) says there is no
  opt-out event; the STOP text itself arrives as `message.received`; the contacts API may carry the
  DND flags (field name not in the public schema); a refused send may raise `message.not_sent`.
- Also from Votel's AI assistant (2026-12-03), not yet checked: every webhook delivery carries a
  `dataschema` URL (`…/api/outbound-webhooks/schemas/<date>/<event>`) with that event's
  machine-readable schema; the Webhooks screen has "Send test event"; `subject` is
  `<resource>/<id>` (for example `contact/<uuid>`). It could not find the `WhatsAppMessageData`
  fields or the `message.received` fields either. Votel support: support@votel.ai, or in the app
  Help & Support → Talk to a person. Questions drafted 2026-12-03; record the answers here.

## Workflow building blocks for an app's messages (checked 2026-12-03)

From the workflow catalog (`search_workflow_capabilities`, `get_workflow_capability_docs`, agency
account) and the help docs.

- **No step sends a WhatsApp template.** WhatsApp appears only in `send_document` (a file, on the
  conversation's channel) and `follow_up_later` (`channel: whatsapp`); both send free-form messages,
  and the docs say a WhatsApp send outside the 24-hour window fails in delivery. A message a business
  starts on WhatsApp has no workflow route; it goes from the app's server through
  `/api/messaging/send` with a template (verified 2026-12-03).
- **No WhatsApp trigger.** Triggers for messages in are `sms_inbound`, `email_inbound` and
  `conversation`; WhatsApp reaches an AI agent through its channel switches, which then runs the
  agent's conversation workflow.
- **`sms_inbound`** gives `from_number`, `to_number`, `message`, `channel_id`, `sms_id`, `lead`;
  STOP, HELP, CANCEL and UNSUBSCRIBE never reach it (the network handles them).
- **An agent can call an outside API during a conversation**: the `webhook` step (GET/POST/PUT/
  DELETE, JSON or form, headers) inside the conversation workflow, with `{{stage_outputs.<id>.response}}`
  usable in the next Conversation step
  (https://docs.stellarasystems.com/docs/faq/can-my-ai-agent-update-another-system-like-my-own-crm-or-a-student-portal-during/).
  One agent answers every channel switched on for it: phone, SMS (after 10DLC), email, social, chat
  (https://docs.stellarasystems.com/docs/faq/can-one-ai-agent-answer-phone-calls-texts-emails-social-messages-and-my-website/).
- **Texts out from a workflow:** the `sms` step (to any number, from one of the account's numbers),
  for example in a `webhook`-triggered workflow the app calls; the HTTP API (`/api/sms/send`) does
  the same without a workflow.
- UNVERIFIED: that an agent's conversation workflow runs on a WhatsApp message the same way it does
  on a text; whether the `webhook` step can sign its request (only headers and basic auth are listed).

Last checked: 2026-12-03
