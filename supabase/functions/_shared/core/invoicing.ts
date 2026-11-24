/**
 * Whether the office may invoice an order. A product without a price does not stop it:
 * its line waits for one. But an invoice is never all zeros, and one the kitchen asked
 * to cancel waits for the office's answer. Pure, no I/O.
 */

import { type CancelRequest, cancelAsked } from './cancelRequest.ts'
import type { Cents, Thousandths } from './money.ts'
import type { OrderStatus } from './orderStatus.ts'

interface InvoiceLine {
  quantity: Thousandths
  unitPrice?: Cents | null
}

interface InvoiceableOrder {
  status: OrderStatus
  lines: readonly InvoiceLine[]
  requests: readonly InvoiceLine[]
  cancelRequest?: CancelRequest
}

export class NotInvoiceableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotInvoiceableError'
  }
}

/** At least one line is sent and has a price above zero. */
export function hasSomethingToInvoice(order: Pick<InvoiceableOrder, 'lines' | 'requests'>): boolean {
  return [...order.lines, ...order.requests].some((line) => line.quantity > 0 && (line.unitPrice ?? 0) > 0)
}

export function assertInvoiceable(order: InvoiceableOrder): void {
  if (cancelAsked(order)) throw new NotInvoiceableError('The kitchen asked to cancel this order.')
  if (!hasSomethingToInvoice(order)) throw new NotInvoiceableError('No line of this order has a price.')
}
