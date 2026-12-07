import { type CreditableInvoice, type CreditLineInput, type CreditMemo, creditReasons, lineCredit, planCreditMemo } from '@core/creditMemos'
import type { StatementCredit } from '@core/statements'
import { lineAmount } from '@core/money'
import { RefusedError } from '@core/orderInput'
import type { IsoDate } from '@core/ordering'
import { allocate, daysOverdue, drawCredit, dueOn, invoiceStatus, oldestFirst, openingBalancePlan, paymentDefaults, type OpeningBalancePreview, type OpeningBalanceSet, type OwedInvoiceLine, type PaymentRecord } from '@core/payments'

import type { ClientOwed, InvoicePayment, OpeningBalanceDone, PaymentFilter, RecordPaymentInput, ReverseKind } from '../model/payments'

/** An issued invoice of the demo, as the ledger needs it. */
export interface DemoInvoice {
  id: string
  number: string
  date: string
  clientId: string
  clientName: string
  locationId: string
  locationName: string
  totalCents: number
  /** Its lines as invoiced, for credit memos. */
  lines?: { itemId: string; lineOf?: string; description: string; unit: string; quantity: number; unitPriceCents: number }[]
  /** Its order was delivered: only then may it be credited. */
  delivered?: boolean
}

interface Payment {
  id: string
  requestId: string
  clientId: string
  clientName: string
  receivedOn: string
  amountCents: number
  method: PaymentRecord['method']
  reference?: string
  statementId?: string
  recordedAt: string
  reversed?: { kind: string; reason: string; at: string }
}

interface Applied {
  id: string
  paymentId: string
  invoiceId: string
  amountCents: number
  requestId?: string
  /** Taken off its invoice: the money is the client's credit again. */
  off?: boolean
}

/**
 * The demo's payments, kept in the tab: recorded, applied, reversed and moved by the same rules the
 * database keeps (oldest first, the rest as credit, a reversal never erasing what was recorded).
 */
/** `termsOf`: the days a client's invoices are due in, its own or the business's. */
export function createPrototypePayments(today: IsoDate, invoices: () => DemoInvoice[], termsOf: (clientId: string) => number = () => paymentDefaults.terms) {
  const payments: Payment[] = []
  const applied: Applied[] = []
  let count = 0
  const next = (kind: string) => `${kind}-${(count += 1)}`

  const memos: CreditMemo[] = []
  /** Each memo's request id, so a retry issues nothing new. */
  const memoRequests = new Map<string, string>()
  /** What memos in force took off an invoice. */
  const creditedOn = (invoiceId: string) => memos.filter((memo) => memo.invoiceId === invoiceId && memo.status === 'issued').reduce((sum, memo) => sum + memo.totalCents, 0)

  const live = (row: Applied) => !row.off && payments.find((payment) => payment.id === row.paymentId)?.reversed === undefined
  const paidOn = (invoiceId: string) => applied.filter((row) => row.invoiceId === invoiceId && live(row)).reduce((sum, row) => sum + row.amountCents, 0)
  const creditOf = (payment: Payment) =>
    payment.reversed ? 0 : payment.amountCents - applied.filter((row) => row.paymentId === payment.id && !row.off).reduce((sum, row) => sum + row.amountCents, 0)

  function line(invoice: DemoInvoice): OwedInvoiceLine {
    const paidCents = paidOn(invoice.id)
    const billable = invoice.totalCents - creditedOn(invoice.id)
    const owedCents = Math.max(billable - paidCents, 0)
    const due = dueOn(invoice.date, termsOf(invoice.clientId))
    return { ...invoice, dueOn: due, paidCents, owedCents, daysOverdue: daysOverdue(due, owedCents, today), status: invoiceStatus(billable, paidCents) }
  }

  /** Where one invoice stands with money. */
  function of(invoice: DemoInvoice): InvoicePayment {
    const { id, clientId, status, totalCents, paidCents, owedCents, dueOn: due, daysOverdue: late } = line(invoice)
    const last = applied
      .filter((row) => row.invoiceId === id && live(row))
      .map((row) => payments.find((payment) => payment.id === row.paymentId)?.receivedOn ?? '')
      .sort()
      .at(-1)
    const credited = creditedOn(id)
    return { invoiceId: id, clientId, status, totalCents, ...(credited > 0 ? { creditedCents: credited } : {}), paidCents, owedCents, dueOn: due, daysOverdue: late, ...(last ? { lastPaidOn: last } : {}) }
  }

  function owed(clientId: string): ClientOwed {
    return {
      invoices: invoices()
        .filter((invoice) => invoice.clientId === clientId)
        .map(line)
        .filter((invoice) => invoice.owedCents > 0)
        .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number, 'en', { numeric: true })),
      creditCents: payments.filter((payment) => payment.clientId === clientId).reduce((sum, payment) => sum + creditOf(payment), 0),
      methods: [...paymentDefaults.methods],
    }
  }

  function record(payment: Payment): PaymentRecord {
    const numbers = new Map(invoices().map((invoice) => [invoice.id, invoice.number]))
    return {
      id: payment.id,
      clientId: payment.clientId,
      clientName: payment.clientName,
      receivedOn: payment.receivedOn,
      amountCents: payment.amountCents,
      method: payment.method,
      ...(payment.reference ? { reference: payment.reference } : {}),
      ...(payment.statementId ? { statementId: payment.statementId } : {}),
      recordedBy: 'Demo office',
      recordedAt: payment.recordedAt,
      ...(payment.reversed ? { reversed: payment.reversed } : {}),
      creditCents: creditOf(payment),
      applications: applied
        .filter((row) => row.paymentId === payment.id)
        .map((row) => ({ id: row.id, invoiceId: row.invoiceId, invoiceNumber: numbers.get(row.invoiceId) ?? '', appliedCents: live(row) ? row.amountCents : 0, amountCents: row.amountCents })),
    }
  }

  /** Newest first: by id, invoice, client, statement or check number, else the latest, as many as asked (50). */
  function find(filter: PaymentFilter & { statementId?: string }): PaymentRecord[] {
    const reference = filter.reference?.toLocaleLowerCase()
    return payments
      .filter(
        (payment) =>
          (!filter.paymentId || payment.id === filter.paymentId) &&
          (!filter.invoiceId || applied.some((row) => row.paymentId === payment.id && row.invoiceId === filter.invoiceId)) &&
          (!filter.clientId || payment.clientId === filter.clientId) &&
          (!filter.statementId || payment.statementId === filter.statementId) &&
          (!reference || payment.reference?.toLocaleLowerCase().includes(reference)),
      )
      .map(record)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
      .slice(0, filter.limit ?? 50)
  }

  function recordPayment(input: RecordPaymentInput): { paymentId: string; creditCents: number } {
    const earlier = payments.find((payment) => payment.requestId === input.requestId)
    if (earlier) return { paymentId: earlier.id, creditCents: creditOf(earlier) }
    if (input.receivedOn > today) throw new RefusedError('invalid', 'future_date')
    const client = invoices().find((invoice) => invoice.clientId === input.clientId)
    if (!client) throw new RefusedError('not_allowed')
    const open = owed(input.clientId).invoices
    const named = input.invoiceIds
    if (named?.some((invoiceId) => !open.some((invoice) => invoice.id === invoiceId))) throw new RefusedError('stale')
    const { applications, creditCents } = allocate(input.amountCents, named ? open.filter((invoice) => named.includes(invoice.id)) : open)
    const payment: Payment = {
      id: next('pay'),
      requestId: input.requestId,
      clientId: input.clientId,
      clientName: client.clientName,
      receivedOn: input.receivedOn,
      amountCents: input.amountCents,
      method: input.method,
      ...(input.reference ? { reference: input.reference } : {}),
      ...(input.statementId ? { statementId: input.statementId } : {}),
      recordedAt: new Date().toISOString(),
    }
    payments.push(payment)
    for (const application of applications) applied.push({ id: next('app'), paymentId: payment.id, ...application })
    return { paymentId: payment.id, creditCents }
  }

  function reversePayment(paymentId: string, kind: ReverseKind, reason: string) {
    const payment = payments.find((item) => item.id === paymentId)
    if (!payment) throw new RefusedError('not_allowed')
    payment.reversed ??= { kind, reason, at: new Date().toISOString() }
  }

  function reverseApplication(applicationId: string): number {
    const row = applied.find((item) => item.id === applicationId)
    if (!row) throw new RefusedError('not_allowed')
    if (!live(row)) return 0
    row.off = true
    return row.amountCents
  }

  function applyCredit(clientId: string, invoiceId: string, requestId: string, amountCents?: number): number {
    const earlier = applied.filter((row) => row.requestId === requestId)
    if (earlier.length > 0) return earlier.reduce((sum, row) => sum + row.amountCents, 0)
    const { invoices: open, creditCents } = owed(clientId)
    const invoice = open.find((item) => item.id === invoiceId)
    if (!invoice) throw new RefusedError('stale')
    if (amountCents !== undefined && (amountCents > invoice.owedCents || amountCents > creditCents)) throw new RefusedError('invalid', 'too_much')
    const amount = amountCents ?? Math.min(invoice.owedCents, creditCents)
    if (amount <= 0) throw new RefusedError('invalid', 'no_credit')
    const credits = payments.filter((payment) => payment.clientId === clientId).map((payment) => ({ paymentId: payment.id, receivedOn: payment.receivedOn, creditCents: creditOf(payment) }))
    for (const drawn of drawCredit(credits, amount)) applied.push({ id: next('app'), invoiceId, requestId, ...drawn })
    return amount
  }

  let opening: (OpeningBalanceSet & { requestId: string; done: OpeningBalanceDone }) | undefined

  /** Every invoice before the day still owing, oldest first, and what one payment per client would settle. */
  function previewOpening(asOf: string): OpeningBalancePreview {
    if (asOf > today) throw new RefusedError('invalid', 'future_date')
    const before = oldestFirst(invoices().filter((invoice) => invoice.date < asOf).map(line)).filter((invoice) => invoice.owedCents > 0)
    const plan = openingBalancePlan(before, [])
    const nameOf = (clientId: string) => before.find((invoice) => invoice.clientId === clientId)?.clientName ?? ''
    return {
      asOf,
      invoices: before.map(({ id, number, date, owedCents, clientId, clientName }) => ({ id, number, date, owedCents, clientId, clientName })),
      clients: plan.byClient.map((client) => ({ ...client, clientName: nameOf(client.clientId) })),
      open: [],
      notFound: [],
    }
  }

  /** Once only: one Opening balance payment per client, applied to every invoice before the day but those named. */
  function setOpening(asOf: string, open: string[], requestId: string): OpeningBalanceDone {
    if (opening) {
      if (opening.requestId === requestId) return opening.done
      throw new RefusedError('stale')
    }
    const before = previewOpening(asOf).invoices
    const plan = openingBalancePlan(before, open)
    const at = new Date().toISOString()
    let cents = 0
    for (const client of plan.byClient) {
      const payment: Payment = {
        id: next('pay'),
        requestId: `${requestId}-${client.clientId}`,
        clientId: client.clientId,
        clientName: before.find((invoice) => invoice.clientId === client.clientId)?.clientName ?? client.clientId,
        receivedOn: asOf,
        amountCents: client.amountCents,
        method: 'opening_balance',
        reference: `Opening balance ${asOf}`,
        recordedAt: at,
      }
      payments.push(payment)
      for (const invoice of before.filter((each) => each.clientId === client.clientId && plan.settle.includes(each.id)))
        applied.push({ id: next('app'), paymentId: payment.id, invoiceId: invoice.id, amountCents: invoice.owedCents })
      cents += client.amountCents
    }
    const done = { payments: plan.byClient.length, cents, open: plan.open, notFound: plan.notFound }
    opening = { asOf, at, payments: done.payments, cents, requestId, done }
    return done
  }

  const openingBalance = (): OpeningBalanceSet | null => (opening ? { asOf: opening.asOf, at: opening.at, payments: opening.payments, cents: opening.cents } : null)

  /** An invoice's lines, what each still has to credit, and its memos, newest first. */
  function creditable(invoiceId: string): CreditableInvoice {
    const invoice = invoices().find((item) => item.id === invoiceId)
    if (!invoice) throw new RefusedError('not_allowed')
    const inForce = memos.filter((memo) => memo.invoiceId === invoiceId && memo.status === 'issued').flatMap((memo) => memo.lines)
    return {
      invoiceId,
      number: invoice.number,
      creditable: invoice.delivered === true,
      lines: (invoice.lines ?? []).map((item) => {
        const taken = inForce.filter((line) => line.itemId === item.itemId)
        return {
          ...item,
          amountCents: lineAmount(item.unitPriceCents, item.quantity),
          creditedQuantity: taken.filter((line) => line.reason !== 'price').reduce((sum, line) => sum + line.quantity, 0),
          creditedCents: taken.reduce((sum, line) => sum + line.amountCents, 0),
        }
      }),
      memos: memos.filter((memo) => memo.invoiceId === invoiceId).reverse(),
    }
  }

  /** Issues a memo by the server's rules; paid beyond what it now owes, the newest applications return to credit. */
  function issueCreditMemo(invoiceId: string, lines: CreditLineInput[], note: string, requestId: string) {
    const earlier = memos.find((memo) => memo.id === memoRequests.get(requestId))
    if (earlier) return { memoId: earlier.id, number: earlier.number, totalCents: earlier.totalCents, returnedCents: 0 }
    const invoice = creditable(invoiceId)
    if (!invoice.creditable) throw new RefusedError('closed')
    const plan = planCreditMemo(invoice.lines, lines)
    if (!plan.ok) throw new RefusedError('invalid', plan.problem)
    const memo: CreditMemo = {
      id: next('memo'),
      number: `CM-${memos.length + 1}`,
      invoiceId,
      issuedAt: new Date().toISOString(),
      totalCents: plan.totalCents,
      status: 'issued',
      ...(note.trim() ? { memo: note.trim() } : {}),
      lines: lines.map((asked) => {
        const line = invoice.lines.find((item) => item.itemId === asked.itemId)!
        return { itemId: asked.itemId, ...(line.lineOf ? { lineOf: line.lineOf } : {}), description: line.description, unit: line.unit, quantity: asked.quantity, reason: asked.reason, amountCents: lineCredit(line, asked) }
      }),
    }
    memos.push(memo)
    memoRequests.set(requestId, memo.id)
    const total = invoices().find((item) => item.id === invoiceId)?.totalCents ?? 0
    let excess = paidOn(invoiceId) - (total - creditedOn(invoiceId))
    let returnedCents = 0
    for (const row of applied.filter((item) => item.invoiceId === invoiceId && live(item)).reverse()) {
      if (excess <= 0) break
      if (row.amountCents <= excess) {
        row.off = true
        excess -= row.amountCents
        returnedCents += row.amountCents
      } else {
        // Part of it stays: the rest is split off as returned.
        row.amountCents -= excess
        applied.push({ id: next('app'), paymentId: row.paymentId, invoiceId, amountCents: excess, off: true })
        returnedCents += excess
        excess = 0
      }
    }
    return { memoId: memo.id, number: memo.number, totalCents: memo.totalCents, returnedCents }
  }

  /** An invoice's memos in force, oldest first, as a statement lists them under it. */
  function creditsOf(invoiceId: string): StatementCredit[] {
    return memos
      .filter((memo) => memo.invoiceId === invoiceId && memo.status === 'issued')
      .map((memo) => ({ number: memo.number, date: memo.issuedAt.slice(0, 10), cents: memo.totalCents, reasons: creditReasons.filter((reason) => memo.lines.some((item) => item.reason === reason)) }))
  }

  function voidCreditMemo(memoId: string, reason: string) {
    const memo = memos.find((item) => item.id === memoId)
    if (!memo) throw new RefusedError('not_allowed')
    if (memo.status === 'void') return { memoId, number: memo.number, voided: false }
    Object.assign(memo, { status: 'void', voidReason: reason, voidedAt: new Date().toISOString() })
    return { memoId, number: memo.number, voided: true }
  }

  return { of, owed, find, recordPayment, reversePayment, reverseApplication, applyCredit, previewOpening, setOpening, openingBalance, creditable, issueCreditMemo, voidCreditMemo, creditsOf }
}
