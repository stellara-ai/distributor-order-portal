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
- Each order it paid shows **Payment taken off** in its history, with the kind and why, and the payment to open. A payment returned to credit by a voided or revised invoice, or by a credit memo, shows the same way.
- If a receipt went for it, the same billing contacts get a short correction. Undone before its receipt went, nothing is sent.
- The audit log records the reversal and its reason.

## Steps on screen

### English

**Reverse a payment**

1. Open an invoiced order and, under **Payment**, tap the payment.
2. On the payment's page, tap **Reverse payment**.
3. Choose why: **Bounced**, **Recorded twice**, **Wrong client** or **Other** (write it).
4. Tap **Reverse payment**. Its invoices owe again; the payment stays on record as reversed.

Right after recording, **Undo** on the **Payment recorded** notice does the same, as a mistake.

**Move money to another invoice**

1. On the payment's page, tap **Move** beside the invoice.
2. Pick the invoice it should pay instead. The first owes it again; the one picked is paid from it.

### Español

**Anular un pago**

1. Abra un pedido facturado y, debajo de **Pago**, toque el pago.
2. En la página del pago, toque **Anular pago**.
3. Elija el motivo: **Rebotó**, **Registrado dos veces**, **Cliente equivocado** u **Otro** (escríbalo).
4. Toque **Anular pago**. Sus facturas vuelven a deber; el pago queda registrado como anulado.

Justo después de registrarlo, **Deshacer** en el aviso **Pago registrado** hace lo mismo, como un error.

**Pasar dinero a otra factura**

1. En la página del pago, toque **Pasar** junto a la factura.
2. Elija la factura que debe pagar en su lugar. La primera vuelve a deber; la elegida se paga con ese dinero.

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
