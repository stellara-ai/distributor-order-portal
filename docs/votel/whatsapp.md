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

## Clean procedure

*(Written once the first business is through; until then see the lessons above.)*

Last checked: 2026-12-01
