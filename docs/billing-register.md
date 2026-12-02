# Billing register

Where each business pays for each outside service, and how to change it. Update a row every time a
payment method or billing account is added, changed or removed, in the same session, with the date.
Only what identifies a card (brand and last four) and an account (its ID and console link) is kept
here: never a full card number, an expiry date, a security code or a password.

**To change a payment method:** the business's owner (or Stellara on their word) signs in where
"Signed in as" says, opens "Change it at", and adds or replaces the card there. Claude can open the
page and move through it with Playwright; the card itself is always typed by a person. Then update
the row below.

---

## LAMO Distributor

| Service | Pays for | Account | Payment method | Signed in as | Change it at | Since |
|---|---|---|---|---|---|---|
| Google Cloud | Address lookups (Places API, Address Validation), key `google_places_key` | Billing account "LAMO Distributor" `01839E-5EE1DC-A90AC5`, project `lamo-distributor-portal`; payments profile "LAMO DISTRIBUTOR CORP." | Visa ••••9429 (primary) | klondono@stellara.ai | console.cloud.google.com/billing/01839E-5EE1DC-A90AC5/payment | 2026-12-02 |
| Meta (WhatsApp) | WhatsApp messages the business starts (templates), past the free replies | LAMO Distributor's WhatsApp account in its Meta business portfolio | Olga's card, added 2026-12-02 (brand and last four: to record) | The business portfolio's admin (Olga; klondono@stellara.ai has access) | business.facebook.com → Billing & payments → WhatsApp | 2026-12-02 |
| Votel | Email, texts, texting registration (10DLC), WhatsApp connection | Sub-account `7d0a8255` | None: on Stellara's internal plan, charged $0 so far | Votel agency (Stellara) | Votel sub-account → Settings → Billing (wallet) | 2026-11-25 |

---

## Stellara (the platform's own accounts, the default when a business has none of its own)

| Service | Pays for | Account | Payment method | Signed in as | Change it at | Since |
|---|---|---|---|---|---|---|
| Google Cloud | The default address-lookup key (`GOOGLE_PLACES_KEY` secret), project `order-portal-516402` | "My Billing Account" `01E587-7F513F-5D6429`, free trial ($300 credit, ends about 2027-03-01); payments profile "Stellara AI LLC" | Mercury Debit Mastercard ••6037 | klondono@stellara.ai | console.cloud.google.com/billing/01E587-7F513F-5D6429/payment | 2026-11-30 |

Last checked: 2026-12-02
