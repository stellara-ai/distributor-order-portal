import type * as z from 'zod'

import type { Cents } from '@core/money'
import type { Aging, AgingRow, Balance, BillingContact, ClientBalance, InvoicePaymentStatus, OpeningBalancePreview, OpeningBalanceSet, OwedInvoiceLine, PaymentFilter, PaymentMethod, PaymentRecord, recordPaymentInput } from '@core/payments'
import type { StatementDetail, StatementRecord, StatementSection, StatementStatus } from '@core/statements'
import type { ClientPayments } from '@core/clientSettings'

export type { Aging, AgingRow, BillingContact, ClientBalance, OpeningBalancePreview, OpeningBalanceSet, OwedInvoiceLine, PaymentFilter, PaymentMethod, PaymentRecord, StatementDetail, StatementRecord, StatementSection, StatementStatus }

/** Every client owing, overdue first, and the columns added up. */
export interface AgingReport {
  clients: AgingRow[]
  totals: Balance & { creditCents: Cents }
}

/** A statement prepared, or none when the client owes nothing. */
export type PreparedStatement = { statementId: string; number: number; ready: boolean } | { statementId: null }

/** A billing contact as the screen sends it: one without an id is new. */
export type BillingContactDraft = Omit<BillingContact, 'id'> & { id?: string }

/** A client's own payment settings to change; null puts the business's back. */
export type ClientPaymentsChange = { [K in keyof ClientPayments]?: ClientPayments[K] | null }

/** A payment as the screens send it to be recorded; the use case checks it again. */
export type RecordPaymentInput = z.input<typeof recordPaymentInput>

/** Where an order's issued invoice stands with money, as the database works it out. */
export interface InvoicePayment {
  invoiceId: string
  clientId: string
  status: InvoicePaymentStatus
  totalCents: Cents
  /** What credit memos in force took off it; absent when none. */
  creditedCents?: Cents
  paidCents: Cents
  owedCents: Cents
  dueOn: string
  daysOverdue: number
  /** The day of the latest payment applied to it. */
  lastPaidOn?: string
}

/** A client's invoices still owed, oldest first, its credit, and the methods the business takes. */
export interface ClientOwed {
  invoices: OwedInvoiceLine[]
  creditCents: Cents
  methods: PaymentMethod[]
}

/** Why a payment is taken back: it bounced, or it was a mistake (recorded twice, wrong client, other). */
export type ReverseKind = 'bounced' | 'mistake'

/** Setting the opening balance: what it settled, and the numbers named that matched no invoice. */
export interface OpeningBalanceDone {
  payments: number
  cents: Cents
  open: string[]
  notFound: string[]
}
