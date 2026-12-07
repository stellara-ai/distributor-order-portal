import type * as z from 'zod'

import type { Cents } from '@core/money'
import type { InvoicePaymentStatus, OwedInvoiceLine, PaymentMethod, PaymentRecord, recordPaymentInput } from '@core/payments'

export type { OwedInvoiceLine, PaymentMethod, PaymentRecord }

/** A payment as the screens send it to be recorded; the use case checks it again. */
export type RecordPaymentInput = z.input<typeof recordPaymentInput>

/** Where an order's issued invoice stands with money, as the database works it out. */
export interface InvoicePayment {
  invoiceId: string
  clientId: string
  status: InvoicePaymentStatus
  totalCents: Cents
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
