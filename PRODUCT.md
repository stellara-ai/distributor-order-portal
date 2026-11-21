# Product

<!-- impeccable:product-schema 1 -->

Product context for design work. The spec of record is `docs/build-spec.md`; decisions and their reasons are in `docs/decisions.md`. Where this file and those disagree, they win and this file is corrected.

## Platform

web

## Users

- **Client user (kitchen staff, chefs).** Orders for the locations their membership lists. Works on a phone. Some walk the cooler and storeroom entering quantities as they count; others sit down with a prepared count sheet and enter the order in one go. Both must be served by the same screen. Many read Spanish first.
- **Business admin (the distributor's office and owner).** Confirms orders, substitutes products, issues and corrects invoices, prints, keeps the catalog and settings. Works on a phone and at a desk.
- **Driver** (phase 3). Delivers and collects a signature at the door, on a phone.
- **Platform owner.** Creates and manages businesses, at a desk.

## Product Purpose

A wholesale distributor's clients order from a priced list on a phone; the office confirms, invoices and prints; the order matches the invoice at delivery. Success for the first client: every location places its orders in the portal, sees the current price of every product before sending, and receives an invoice that matches the order.

## Positioning

Each distributor gets the app under its own domain and its own colours. Every action is a tool first and a screen second, so the office can also direct the app from an AI app, with every change confirmed before it happens.

## Operating Context

- A location orders about every three days. An order holds about 25 products (up to about 60). About 70% of an order's products were also ordered by that location in the previous week. Source: two months of one business's invoices, measured 2026-11-20.
- The catalog holds about 200 products in a few categories (produce, bakery, dairy, meat). Units vary widely (case, pound, each, dozen, bag and more). Quantities are almost always whole numbers and are often large (30, 35, 60).
- Today the clients order with emailed order sheets. The invoice is printed and signed on paper at delivery.
- Kitchens are bright, busy and wet. Phones are used one-handed.

## Capabilities and Constraints

- Words: business (the distributor), client (an organization it sells to), location (one delivery address), contact, user. "Tenant", "company" and "customer" are not used.
- English and Spanish on every screen. No text is typed into a screen; every string comes from the translation files.
- Mobile first for every screen; layouts adapt to tablet and desktop widths.
- Touch first on the client's ordering screens, the delivery and signature screens, and the invoice shown at the door: pressable things at least 44 by 44 points, nothing depends on hover, the main action within reach of the thumb.
- Prices, totals and invoice numbers always come from the server. The screen never calculates a price the server does not also calculate.
- A draft order stays on the device and survives a lost connection. Sending twice never creates two orders.
- A request for something not in the catalog is a note to the office, never priced automatically.
- Invoices never show discount wording unless a discount was applied.
- Stack: Vue 3, Tailwind 4 tokens, Nuxt UI 4 for interactive components; the ordering screen and signature pad are hand-built.

## Brand Commitments

- Each business's own logo and colours drive the design through brand variables, loaded from the database with the session. Until a business sets its own, the app shows Stellara's brand (electric violet #7C3AED, Poppins). The first business supplied its logo and brand board (colours and Poppins) on 2026-11-17; the files stay off the repository.
- "Premium means fast and obvious": large tap targets, readable prices, few steps to send an order, layouts that work equally well in Spanish.
- Animation is last and small. It confirms an action and switches off when the device asks for reduced motion.

## Evidence on Hand

- Real client files (purchase order, invoices, order sheets, catalog) are in `inputs/`, which is never committed. They may inform ranges and patterns. No real client name, product price or person may appear in the repository, in tests or in a prototype.
- Prototype data is invented.
- Absent: any photograph or testimonial.

## Product Principles

1. The user experience leads the technology.
2. The usual order should take seconds; the unusual one should still be easy.
3. The price is always visible before sending, and the order matches the invoice.
4. Nothing is lost: a draft survives a closed app and a dropped connection.
5. AI proposes, code commits.

## Accessibility & Inclusion

- Spanish and English are equal; no layout may depend on English word lengths.
- Readable at arm's length under bright light, with wet or gloved hands: large type for names, prices and quantities, strong contrast.
- Reduced motion is respected.
- Each person chooses an appearance (automatic, light, dark, high contrast) and a text size (standard, large, largest). High contrast is for bright sun and low vision: a driver with diabetes may not see well in direct Florida sun.
