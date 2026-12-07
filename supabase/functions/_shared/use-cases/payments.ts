/**
 * Payments (payments-spec.md, sections 4, 9 and 11): record money received from a client against its
 * invoices, apply its credit, reverse a payment, and set the opening balance. Someone whose role keeps
 * payments asks; the database checks again and decides every amount under its locks. An AI agent
 * calls the same actions ("record LemonTree's check 1234 for $3,240 against statement S-1042").
 * Each is safe to repeat: the same request id records nothing new.
 */
import { RefusedError } from '../core/orderInput.ts'
import {
  allocate,
  type Application,
  applyCreditInput,
  type Credit,
  drawCredit,
  findPaymentsInput,
  type InvoiceBefore,
  openingBalanceInput,
  openingBalancePlan,
  type OwedInvoice,
  type OwedInvoiceLine,
  owedInvoicesInput,
  type PaymentFilter,
  type PaymentRecord,
  type PaymentSettings,
  type RecordPaymentInput,
  recordPaymentInput,
  reverseApplicationInput,
  reversePaymentInput,
} from '../core/payments.ts'
import { parsed } from './chefOrders.ts'

export interface PaymentStore {
  /** Today where the business is, its payment settings, and whether the person may keep payments. */
  business(): Promise<{ today: string; settings: PaymentSettings; mayManage: boolean }>
  /** The client's invoices still owed; undefined when it is not one of the business's clients. */
  owed(clientId: string): Promise<OwedInvoice[] | undefined>
  /** The client's payments with credit left. */
  credits(clientId: string): Promise<Credit[]>
  /** The payment recorded under this request id, if one was. */
  recorded(requestId: string): Promise<{ paymentId: string; creditCents: number } | undefined>
  record(payment: RecordPaymentInput, applications: Application[]): Promise<{ paymentId: string; creditCents: number }>
  /** What was applied under this request id, if anything was. */
  appliedBy(requestId: string): Promise<number | undefined>
  apply(clientId: string, rows: { paymentId: string; invoiceId: string; amountCents: number }[], requestId: string): Promise<number>
  /** Gives what was taken off invoices and is no longer the client's money. */
  reverse(paymentId: string, kind: 'bounced' | 'mistake', reason: string): Promise<number>
  /** Every issued invoice dated before the day, with what it owes. */
  invoicesBefore(asOf: string): Promise<InvoiceBefore[]>
  setOpeningBalance(asOf: string, invoiceIds: string[], requestId: string): Promise<{ payments: number; cents: number }>
  /** Invoices still owed, oldest first, as the person may read them. */
  owedLines(filter: { clientId?: string; locationId?: string; overdueOnly?: boolean }): Promise<OwedInvoiceLine[]>
  /** The client's credit left, in all. */
  creditOf(clientId: string): Promise<number>
  /** Payments as the person may read them, newest first. */
  findPayments(filter: PaymentFilter): Promise<PaymentRecord[]>
  /** Gives what returned to credit (nothing when it was already off). */
  reverseApplication(applicationId: string, reason: string): Promise<number>
}

async function keeper(store: PaymentStore) {
  const business = await store.business()
  if (!business.mayManage) throw new RefusedError('not_allowed')
  return business
}

/**
 * Records a payment. Against the invoices named, oldest first among them (a short amount leaves the
 * newest partly paid), else against the client's owed invoices oldest first; what is over is credit.
 */
export async function recordPayment(store: PaymentStore, input: unknown) {
  const payment = parsed(recordPaymentInput, input)
  const { today, settings } = await keeper(store)
  const earlier = await store.recorded(payment.requestId)
  if (earlier) return earlier
  if (!settings.methods.includes(payment.method)) throw new RefusedError('invalid', 'method_off')
  if (payment.receivedOn > today) throw new RefusedError('invalid', 'future_date')
  const owed = await store.owed(payment.clientId)
  if (!owed) throw new RefusedError('not_allowed')
  // Named invoices must still be owed: one paid meanwhile means the screen is out of date.
  const named = payment.invoiceIds
  if (named && named.some((invoiceId) => !owed.some((invoice) => invoice.id === invoiceId))) throw new RefusedError('stale')
  const { applications } = allocate(payment.amountCents, named ? owed.filter((invoice) => named.includes(invoice.id)) : owed)
  return store.record(payment, applications)
}

/** Applies the client's credit to one of its invoices: the amount given, else as much as both allow. */
export async function applyCredit(store: PaymentStore, input: unknown) {
  const { clientId, invoiceId, amountCents, requestId } = parsed(applyCreditInput, input)
  await keeper(store)
  const earlier = await store.appliedBy(requestId)
  if (earlier !== undefined) return { appliedCents: earlier }
  const owed = await store.owed(clientId)
  if (!owed) throw new RefusedError('not_allowed')
  const invoice = owed.find((candidate) => candidate.id === invoiceId)
  if (!invoice) throw new RefusedError('stale')
  const credits = await store.credits(clientId)
  const available = credits.reduce((total, credit) => total + credit.creditCents, 0)
  const amount = amountCents ?? Math.min(available, invoice.owedCents)
  if (amount <= 0 || amount > invoice.owedCents || amount > available) throw new RefusedError('invalid', 'no_credit')
  const rows = drawCredit(credits, amount).map((drawn) => ({ ...drawn, invoiceId }))
  return { appliedCents: await store.apply(clientId, rows, requestId) }
}

/** Reverses a payment (bounced, or a mistake), with why: its invoices owe again. Asked again, nothing changes. */
export async function reversePayment(store: PaymentStore, input: unknown) {
  const { paymentId, kind, reason } = parsed(reversePaymentInput, input)
  await keeper(store)
  return { unappliedCents: await store.reverse(paymentId, kind, reason) }
}

/**
 * Sets the opening balance: every invoice dated before the day is settled as paid before the app,
 * except those named as still open. Numbers named that match no invoice are listed back.
 */
export async function setOpeningBalance(store: PaymentStore, input: unknown) {
  const { asOf, open, requestId } = parsed(openingBalanceInput, input)
  const { today } = await keeper(store)
  if (asOf > today) throw new RefusedError('invalid', 'future_date')
  const plan = openingBalancePlan(await store.invoicesBefore(asOf), open)
  const done = await store.setOpeningBalance(asOf, plan.settle, requestId)
  return { ...done, open: plan.open, notFound: plan.notFound }
}

/**
 * What is owed: invoices oldest first, and for one client its credit too. Read as the person may (the office).
 * Also the methods the business takes, which are all a payment may be recorded as.
 */
export async function listOwedInvoices(store: PaymentStore, input: unknown) {
  const filter = parsed(owedInvoicesInput, input ?? {})
  const [invoices, { settings }] = await Promise.all([store.owedLines(filter), store.business()])
  return { invoices, methods: settings.methods, ...(filter.clientId ? { creditCents: await store.creditOf(filter.clientId) } : {}) }
}

/** Payments: one, those on an invoice, a client's, or by check number; newest first, 50 unless asked. */
export async function findPayments(store: PaymentStore, input: unknown) {
  const filter = parsed(findPaymentsInput, input ?? {})
  return { payments: await store.findPayments({ ...filter, limit: filter.limit ?? 50 }) }
}

/** Takes one application off its invoice, with why: the invoice owes it again, the client has it as credit. */
export async function reverseApplication(store: PaymentStore, input: unknown) {
  const { applicationId, reason } = parsed(reverseApplicationInput, input)
  await keeper(store)
  return { returnedCents: await store.reverseApplication(applicationId, reason) }
}
