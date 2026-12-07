# Credit memos

## What it does

Credits part of a delivered invoice back to the customer without changing the invoice: items that came short, damaged or refused, or a price charged too high. The invoice owes less by the memo's total. A memo issued by mistake is voided with a reason.

## Who may

Whoever keeps payments (`payments.manage`). By default, **Administrator** and **Billing**.

## Rules

- Only an issued invoice whose order was delivered. Before delivery, the office corrects the invoice instead (Void invoice).
- Prices come from the invoice's own lines. Short, damaged or refused: the price invoiced times the quantity credited. Price: what was charged less the right price, times the quantity.
- No line is credited beyond what was invoiced, in quantity or in money, counting memos issued before.
- On an invoice already paid, what was paid beyond what it now owes becomes the customer's credit, the newest payment first.
- A memo is never changed. Void it, with why: the invoice owes that amount again, and credit the memo already made stays the customer's.
- Each memo is numbered CM-1, CM-2 and on, one series per business.
- Issuing the same memo twice (a retry) issues it once.

## What follows

- The order's history shows the memo (who issued it, its lines and note) and, later, its void with why; the customer's history shows them too, without who.
- The order shows **Credited** beside where it stands, in the lists and on the order, while a memo is in force. Once the order is delivered and paid, **Credited** and **Invoice voided** turn grey: history, not something to act on.
- The invoice's balance, the customer's balance and the next statement show the memo. A statement lists it as its own row under the invoice, its amount taken off; in the spreadsheet it is a row typed "Credit memo".
- Two minutes later, the customer's billing contacts who get receipts are emailed the memo with its lines (when the customer gets receipts). Voided within those two minutes, nothing is sent; voided later, a short notice follows.
- The audit log records it.

## Steps on screen

### English

1. Open a delivered order.
2. On a phone, tap **Actions**, then **Credit**. On a wider screen, tap **Credit memo** under **Payment**.
3. Tick each line to credit. Choose **Short**, **Damaged**, **Refused** or **Price**, and change the quantity if it was not all of it. For **Price**, type the right price.
4. Add a note if you like, then tap **Credit** with the total.
5. The memo shows in the order's history, with its lines. To void it, open **Credit** again (or tap the memo in the history): the memos in force are listed at the top, each with **Void**.

### Español

1. Abra un pedido entregado.
2. En un teléfono, toque **Acciones** y luego **Crédito**. En una pantalla más ancha, toque **Nota de crédito** debajo de **Pago**.
3. Marque cada línea a acreditar. Elija **Faltó**, **Dañado**, **Rechazado** o **Precio**, y cambie la cantidad si no fue todo. Para **Precio**, escriba el precio correcto.
4. Agregue una nota si desea y toque **Acreditar** con el total.
5. La nota aparece en el historial del pedido, con sus líneas. Para anularla, abra **Crédito** de nuevo (o toque la nota en el historial): arriba están las notas vigentes, cada una con **Anular**.

## Tool for agents

### `credit_memos` (read)

- **Told to the model:** "Reads an invoice's lines, what each can still be credited, and its credit memos. Use it before issuing a memo, to name the lines by their ids."
- **Input:** `{ invoiceId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** none.
- **Use case:** `creditMemos` (function `payments`).

### `issue_credit_memo` (write)

- **Told to the model:** "Credits lines of a delivered invoice: short, damaged or refused at the price invoiced, or a price too high by the difference. Amounts come from the invoice. Say each line, why, how many and the total, and issue it only once the person confirms."
- **Input:** `{ invoiceId, lines: [{ itemId, quantity (thousandths), reason: short | damaged | refused | price, priceCents? }], memo?, requestId }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `issueCreditMemo` (function `payments`), checked again in `public.issue_credit_memo`.

### `void_credit_memo` (write)

- **Told to the model:** "Voids a credit memo, with why: its invoice owes that amount again. Say the memo and its amount, and void it only once the person confirms."
- **Input:** `{ memoId, reason }`.
- **Permission:** `payments.manage`.
- **Confirmation:** the person confirms.
- **Use case:** `voidCreditMemo` (function `payments`), checked again in `public.void_credit_memo`.
