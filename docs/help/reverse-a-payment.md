# Reverse a payment

## What it does

Undoes a payment that should not count: a check that bounced, a payment recorded twice, recorded for the wrong client, or another mistake. The payment stays on record, struck through, with why.

## Who may

Whoever keeps payments (`payments.manage`). By default, **Administrator** and **Billing**.

## Rules

- A reason is required (up to 280 characters). The kind is **Bounced** or **Mistake**.
- Every invoice the payment paid owes that part again, all at once. Its credit goes too: a reversed payment counts for nothing.
- Nothing is changed or deleted: the reversal is a new record, with who, when and why.
- Reversing a payment already reversed changes nothing.
- Voiding an invoice, or revising it below what was paid, returns that money to the client's credit by itself; no reversal is needed.

## What follows

- The invoices it paid show Unpaid or Partly paid again, and the client's balance rises.
- The audit log records the reversal and its reason.

## Steps on screen

**Reverse** on the payment's page comes with the next step of the build (P.2). These steps are written then, with the screen's exact words, in English and Spanish.

### English

Not on screen yet.

### Español

Aún no está en pantalla.

## Tool for agents

### `reverse_payment` (write)

- **Told to the model:** "Reverses a recorded payment that should not count, such as a bounced check or one recorded twice. Every invoice it paid owes that part again. A reason is required. Say which payment, its amount and the invoices that will owe again, and reverse it only once the person confirms."
- **Input:** `{ paymentId, kind: "bounced" | "mistake", reason }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `reversePayment` (function `payments`), checked again in `public.reverse_payment`.

### `reverse_application` (write)

- **Told to the model:** "Takes the part of a payment applied to one invoice off that invoice, with a reason, for example to move it to the right invoice: the invoice owes it again and the client has it as credit, which apply_credit can then put on another invoice. Say the invoice and the amount, and do it only once the person confirms."
- **Input:** `{ applicationId, reason }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `reverseApplication` (function `payments`), checked again in `public.reverse_application`.
