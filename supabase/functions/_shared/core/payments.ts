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

/** Where one order's invoice stands, as the location's people see it: never a payment's reference. */
export interface InvoiceStanding {
  reference: string
  status: InvoicePaymentStatus
  owedCents: Cents
  dueOn: string
  daysOverdue: number
}

/** A location's money as its people see it, only when the business lets them (payments.customersSee). */
export interface LocationMoney {
  owedCents: Cents
  overdueCents: Cents
  invoices: InvoiceStanding[]
}

/** The business's payment settings in force (spec section 7); the statement settings come with statements. */
export interface PaymentSettings {
  terms: Terms
  methods: PaymentMethod[]
}

export const paymentDefaults: PaymentSettings = { terms: 30, methods: ['check', 'bank_transfer', 'zelle', 'cash'] }

export const isTerms = (value: unknown): value is Terms => (termsChoices as readonly unknown[]).includes(value)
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
/** Before setting it: the date, and any invoice numbers already known to be still owed. */
export const openingBalancePreviewInput = z.object({ asOf: z.iso.date(), open: z.array(z.string().max(40)).max(5000).default([]) })

/** When the business set its opening balance, as kept: the date, when, how many payments, how much. */
export interface OpeningBalanceSet {
  asOf: string
  at: string
  payments: number
  cents: Cents
}

/** An invoice before the opening balance's date, as the screen and agents list it to settle or keep. */
export interface InvoiceBeforeLine extends InvoiceBefore {
  clientName: string
}

/** What setting the opening balance on a date would do, before anyone confirms it. */
export interface OpeningBalancePreview {
  asOf: string
  /** Every invoice before the date that still owes something, oldest first. */
  invoices: InvoiceBeforeLine[]
  /** Per client: what one Opening balance payment would settle. */
  clients: { clientId: string; clientName: string; amountCents: Cents; invoices: number }[]
  /** Numbers named as still owed that were found, and those that match no invoice before the date. */
  open: string[]
  notFound: string[]
}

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

/** Statement settings (spec section 7): kept now, used when statements are prepared and sent. */
export const statementSendings = ['review', 'automatic'] as const
/** Every invoice still owed as of the day, or only those dated in the month before. */
export const statementIncludes = ['owed', 'month'] as const
/** One statement per client with a section per location, or one per location. */
export const statementGroupings = ['client', 'location'] as const
/** What the email carries: the combined PDF, or the spreadsheet too. */
export const statementAttachments = ['pdf', 'both'] as const
/** Who gets a copy of every statement sent: the business's email, its accountant, office people chosen (memberships). */
export const statementCopies = z.strictObject({ business: z.boolean(), accountant: z.boolean(), people: z.array(z.uuid()).max(20) })
export type StatementCopies = z.infer<typeof statementCopies>
export const usualStatementCopies: StatementCopies = { business: true, accountant: false, people: [] }

/** What is owed, split by how late: current (not yet due), then overdue by days. */
export interface Aging {
  currentCents: Cents
  overdue1to30Cents: Cents
  overdue31to60Cents: Cents
  overdue61to90Cents: Cents
  overdue90PlusCents: Cents
}

export interface Balance extends Aging {
  owedCents: Cents
  overdueCents: Cents
}

export interface BillingContact {
  id: string
  name?: string
  email: string
  receivesStatements: boolean
  receivesReceipts: boolean
}

/** A client's balance, each location's, its credit, its terms in force (its own or the business's) and its billing contacts. */
export interface ClientBalance extends Balance {
  clientId: string
  clientName: string
  creditCents: Cents
  terms: { days: Terms; own: boolean }
  locations: (Balance & { locationId: string; locationName: string })[]
  billingContacts: BillingContact[]
}

/** One client's line in the aging report. */
export interface AgingRow extends Balance {
  clientId: string
  clientName: string
  creditCents: Cents
}

/** What invoices still owed add up to, split by how late each is: the database's `client_balances` rule. */
export function balanceOf(lines: readonly { owedCents: Cents; daysOverdue: number }[]): Balance {
  const sum = (keep: (days: number) => boolean) => lines.filter((line) => line.owedCents > 0 && keep(line.daysOverdue)).reduce((total, line) => total + line.owedCents, 0)
  return {
    owedCents: sum(() => true),
    overdueCents: sum((days) => days > 0),
    currentCents: sum((days) => days === 0),
    overdue1to30Cents: sum((days) => days >= 1 && days <= 30),
    overdue31to60Cents: sum((days) => days >= 31 && days <= 60),
    overdue61to90Cents: sum((days) => days >= 61 && days <= 90),
    overdue90PlusCents: sum((days) => days > 90),
  }
}

/** Clients overdue first (most overdue first), then by what they owe, then by name. */
export function agingOrder<T extends { clientName: string; overdueCents: Cents; owedCents: Cents }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => b.overdueCents - a.overdueCents || b.owedCents - a.owedCents || a.clientName.localeCompare(b.clientName))
}

/** The report's totals: every column added up. */
export function agingTotals(rows: readonly (Balance & { creditCents: Cents })[]): Balance & { creditCents: Cents } {
  const sum = (key: keyof Balance | 'creditCents') => rows.reduce((total, row) => total + row[key], 0)
  return {
    owedCents: sum('owedCents'),
    overdueCents: sum('overdueCents'),
    creditCents: sum('creditCents'),
    currentCents: sum('currentCents'),
    overdue1to30Cents: sum('overdue1to30Cents'),
    overdue31to60Cents: sum('overdue31to60Cents'),
    overdue61to90Cents: sum('overdue61to90Cents'),
    overdue90PlusCents: sum('overdue90PlusCents'),
  }
}

export const clientBalanceInput = z.object({ clientId: z.uuid() })
export const agingReportInput = z.object({ overdueOnly: z.boolean().optional() })

const contactInput = z.object({
  /** Absent for a new contact. */
  id: z.uuid().optional(),
  name: z.string().trim().max(120).optional(),
  email: z.email().max(254),
  receivesStatements: z.boolean().default(true),
  receivesReceipts: z.boolean().default(true),
})
/** A client's billing contacts as they should be: the whole list. One left out is removed (kept, inactive). */
export const billingContactsInput = z.object({
  clientId: z.uuid(),
  contacts: z
    .array(contactInput)
    .max(20)
    .refine((contacts) => new Set(contacts.map((contact) => contact.email.toLowerCase())).size === contacts.length, { message: 'An email is listed twice' }),
})

/** A client's own payment settings; null puts the business's back, a key left out stays as it is. */
export const clientPaymentsInput = z
  .object({
    clientId: z.uuid(),
    terms: z.number().refine(isTerms).nullable().optional(),
    grouping: z.enum(statementGroupings).nullable().optional(),
    receipts: z.boolean().nullable().optional(),
    customersSee: z.boolean().nullable().optional(),
  })
  .refine((input) => Object.keys(input).some((key) => key !== 'clientId'), { message: 'Nothing to change' })
