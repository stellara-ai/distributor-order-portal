/**
 * Whether the office may invoice an order. A product without a price does not stop it:
 * its line waits for one. But an invoice is never all zeros, and one the kitchen asked
 * to cancel waits for the office's answer. Pure, no I/O.
 */

import { type CancelRequest, cancelAsked } from './cancelRequest.ts'
import type { Cents, Thousandths } from './money.ts'
import { type OrderStatus, undoUntil } from './orderStatus.ts'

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

/** Something sent has no price yet: the invoice waits for it. */
export function waitsForPrice(order: Pick<InvoiceableOrder, 'lines' | 'requests'>): boolean {
  return [...order.lines, ...order.requests].some((line) => line.quantity > 0 && (line.unitPrice ?? null) === null)
}

/** The office confirmed it and everything sent has a price. The invoice still waits for the time to undo to pass. */
export function canBeIssued(order: InvoiceableOrder): boolean {
  if (order.status !== 'confirmed' && order.status !== 'delivered') return false
  return !waitsForPrice(order) && hasSomethingToInvoice(order)
}

/** Whether the order's invoice exists: it can be issued, and its confirmation can no longer be taken back. */
export function invoiceReady(order: InvoiceableOrder & { confirmedAt?: string; undoUntil?: string }, now: string): boolean {
  const until = undoUntil(order)
  return canBeIssued(order) && (until === undefined || Date.parse(now) > Date.parse(until))
}

/** A confirmed order's invoice should exist within minutes of its time to undo. Past this, something is stuck. */
export const OVERDUE_MS = 3 * 60_000

/** Whether a confirmed order has waited too long for its invoice, counted from the end of its time to undo. */
export function isOverdue(order: InvoiceableOrder & { confirmedAt?: string; undoUntil?: string }, now: number): boolean {
  const until = undoUntil(order)
  return until !== undefined && canBeIssued(order) && now - Date.parse(until) > OVERDUE_MS
}
