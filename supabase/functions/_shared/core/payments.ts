/**
 * Payments (payments-spec.md, section 4): what an invoice still owes, how a payment is spread over a
 * client's invoices, credit, due dates and overdue days. Amounts are whole cents. The database holds
 * the same rules (`invoice_balances`, `record_payment`) and is the one that decides; these let the
 * screens and use cases show and propose the same answer. Pure, no I/O.
 */
import * as z from 'zod'

import type { Cents } from './money.ts'

/** How money arrives, as offered when recording. The opening balance is recorded by the app only. */
export const paymentMethods = ['check', 'bank_transfer', 'zelle', 'cash', 'card', 'other'] as const
export type PaymentMethod = (typeof paymentMethods)[number]

/** Days from the invoice date until it is due; 0 is due on receipt. */
export const termsChoices = [0, 7, 15, 30, 45, 60] as const
export type Terms = (typeof termsChoices)[number]

export type InvoicePaymentStatus = 'unpaid' | 'partly_paid' | 'paid'

/** The business's payment settings in force (spec section 7); the statement settings come with statements. */
export interface PaymentSettings {
  terms: Terms
  methods: PaymentMethod[]
}

export const paymentDefaults: PaymentSettings = { terms: 30, methods: ['check', 'bank_transfer', 'zelle', 'cash'] }

const isTerms = (value: unknown): value is Terms => (termsChoices as readonly unknown[]).includes(value)
const isMethod = (value: unknown): value is PaymentMethod => (paymentMethods as readonly unknown[]).includes(value)

/** The settings as saved, each one missing or not a choice read as its default. */
export function paymentSettingsOf(saved: unknown): PaymentSettings {
  const kept = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {}
  const methods = Array.isArray(kept.methods) ? kept.methods.filter(isMethod) : []
  return {
    terms: isTerms(kept.terms) ? kept.terms : paymentDefaults.terms,
    methods: methods.length > 0 ? [...new Set(methods)] : [...paymentDefaults.methods],
  }
}

/** An issued invoice and what it still owes. */
export interface OwedInvoice {
  id: string
  date: string
  number: string
  owedCents: Cents
}

export interface Application {
  invoiceId: string
  amountCents: Cents
}

function assertAmount(amount: Cents): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError('An amount is whole cents above zero')
}

/** Oldest first: by date, then by number read as a number. */
export function oldestFirst<T extends { date: string; number: string }>(invoices: readonly T[]): T[] {
  return [...invoices].sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number, 'en', { numeric: true }))
}

/**
 * Spreads a payment over invoices, oldest first: each is paid in full while the money lasts, so a
 * short payment leaves the newest partly paid. What is over stays as credit on the client.
 */
export function allocate(amount: Cents, invoices: readonly OwedInvoice[]): { applications: Application[]; creditCents: Cents } {
  assertAmount(amount)
  let left = amount
  const applications: Application[] = []
  for (const invoice of oldestFirst(invoices)) {
    if (left === 0) break
    if (invoice.owedCents <= 0) continue
    const paid = Math.min(left, invoice.owedCents)
    applications.push({ invoiceId: invoice.id, amountCents: paid })
    left -= paid
  }
  return { applications, creditCents: left }
}

/** A payment's amount not yet applied to any invoice. */
export interface Credit {
  paymentId: string
  receivedOn: string
  creditCents: Cents
}

/** Takes an amount from the client's credit, the oldest payment first. Never more than it has. */
export function drawCredit(credits: readonly Credit[], amount: Cents): { paymentId: string; amountCents: Cents }[] {
  assertAmount(amount)
  let left = amount
  const drawn: { paymentId: string; amountCents: Cents }[] = []
  for (const credit of [...credits].sort((a, b) => a.receivedOn.localeCompare(b.receivedOn))) {
    if (left === 0) break
    if (credit.creditCents <= 0) continue
    const taken = Math.min(left, credit.creditCents)
    drawn.push({ paymentId: credit.paymentId, amountCents: taken })
    left -= taken
  }
  if (left > 0) throw new RangeError('More than the client’s credit')
  return drawn
}

/**
 * Paid when nothing is left to pay (an invoice credited in full included), Partly paid when some
 * is paid and some owed, Unpaid when nothing is paid.
 */
export function invoiceStatus(billableCents: Cents, paidCents: Cents): InvoicePaymentStatus {
  if (paidCents >= billableCents) return 'paid'
  return paidCents > 0 ? 'partly_paid' : 'unpaid'
}

const dayMs = 86_400_000
const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / dayMs

/** The invoice date plus the terms in force. */
export function dueOn(invoiceDate: string, terms: number): string {
  return new Date((dayNumber(invoiceDate) + terms) * dayMs).toISOString().slice(0, 10)
}

/** Days past the due date while something is owed; 0 otherwise. */
export function daysOverdue(due: string, owedCents: Cents, today: string): number {
  if (owedCents <= 0) return 0
  return Math.max(0, dayNumber(today) - dayNumber(due))
}

/** Today's date where the business is. */
export function todayIn(timeZone: string, at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(at)
}

/** One invoice from before the module, of a client. */
export interface InvoiceBefore extends OwedInvoice {
  clientId: string
}

/**
 * The opening balance (spec section 11): every invoice before the date is settled except those
 * named as still open. One payment per client covers what it settles; numbers not found are listed.
 */
export function openingBalancePlan(invoices: readonly InvoiceBefore[], openNumbers: readonly string[]) {
  const named = [...new Set(openNumbers.map((number) => number.trim()).filter(Boolean))]
  const numbers = new Set(invoices.map((invoice) => invoice.number))
  const open = named.filter((number) => numbers.has(number))
  const settled = oldestFirst(invoices).filter((invoice) => !open.includes(invoice.number) && invoice.owedCents > 0)
  const byClient = new Map<string, { clientId: string; amountCents: Cents; invoices: number }>()
  for (const invoice of settled) {
    const client = byClient.get(invoice.clientId) ?? { clientId: invoice.clientId, amountCents: 0, invoices: 0 }
    client.amountCents += invoice.owedCents
    client.invoices += 1
    byClient.set(invoice.clientId, client)
  }
  return { settle: settled.map((invoice) => invoice.id), open, notFound: named.filter((number) => !numbers.has(number)), byClient: [...byClient.values()] }
}

const requestId = z.uuid()
const cents = z.number().int().positive().max(100_000_000_00)
const noneTwice = (ids: readonly string[]) => new Set(ids).size === ids.length
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((said) => said || undefined)

/** Recording a payment: against the invoices named (oldest first among them), else the client's owed invoices oldest first. */
export const recordPaymentInput = z.object({
  clientId: z.uuid(),
  amountCents: cents,
  receivedOn: z.iso.date(),
  method: z.enum(paymentMethods),
  reference: optionalText(60),
  note: optionalText(280),
  statementId: z.uuid().optional(),
  invoiceIds: z.array(z.uuid()).max(1000).refine(noneTwice).optional(),
  requestId,
})
export type RecordPaymentInput = z.infer<typeof recordPaymentInput>

/** Applying a client's credit to one invoice; without an amount, as much as both allow. */
export const applyCreditInput = z.object({ clientId: z.uuid(), invoiceId: z.uuid(), amountCents: cents.optional(), requestId })

/** Undoing a payment: a bounced check, or a mistake (recorded twice, wrong client, other), with why. */
export const reverseKinds = ['bounced', 'mistake'] as const
export const reversePaymentInput = z.object({ paymentId: z.uuid(), kind: z.enum(reverseKinds), reason: z.string().trim().min(1).max(280) })

/** The opening balance: the date, and the numbers of the invoices before it still owed. */
export const openingBalanceInput = z.object({ asOf: z.iso.date(), open: z.array(z.string().max(40)).max(5000), requestId })

/** Finding what is owed: by client or location, overdue only when asked. */
export const owedInvoicesInput = z.object({ clientId: z.uuid().optional(), locationId: z.uuid().optional(), overdueOnly: z.boolean().optional() })

/** An issued invoice with what it still owes, as screens and agents read it. */
export interface OwedInvoiceLine {
  id: string
  number: string
  date: string
  dueOn: string
  clientId: string
  clientName: string
  locationId: string
  locationName: string
  totalCents: Cents
  paidCents: Cents
  owedCents: Cents
  daysOverdue: number
  status: InvoicePaymentStatus
}

/** Finding payments: one by its id, those on an invoice, a client's, or by reference (the check number). Newest first. */
export const findPaymentsInput = z.object({
  paymentId: z.uuid().optional(),
  invoiceId: z.uuid().optional(),
  clientId: z.uuid().optional(),
  reference: z.string().trim().min(1).max(60).optional(),
  limit: z.number().int().min(1).max(200).optional(),
})
export type PaymentFilter = z.infer<typeof findPaymentsInput>

/** A payment as screens and agents read it: what it paid, what is left as credit, and whether it was reversed. */
export interface PaymentRecord {
  id: string
  clientId: string
  clientName: string
  receivedOn: string
  amountCents: Cents
  method: PaymentMethod | 'opening_balance'
  reference?: string
  note?: string
  statementId?: string
  recordedBy?: string
  recordedAt: string
  reversed?: { kind: string; reason: string; at: string }
  creditCents: Cents
  /** Each invoice it was put against: appliedCents still counts after any reversal; amountCents was first put against it. */
  applications: { id: string; invoiceId: string; invoiceNumber: string; appliedCents: Cents; amountCents: Cents }[]
}

/** Taking one application off its invoice (to move it): the money is the client's credit again. */
export const reverseApplicationInput = z.object({ applicationId: z.uuid(), reason: z.string().trim().min(1).max(280) })
