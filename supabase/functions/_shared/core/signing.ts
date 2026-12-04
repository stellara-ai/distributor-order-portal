/**
 * What is said of a delivery when an invoice is signed. Signing never changes the invoice.
 * Pure, no I/O; the browser and the use case share these rules.
 */

import type { Thousandths } from './money.ts'
import type { IsoDate } from './ordering.ts'
import type { OrderStatus } from './orderStatus.ts'

/** `signed_early`: signed before it was delivered, so it says nothing of what arrived. */
export const outcomes = ['all_received', 'exceptions', 'not_checked', 'signed_on_paper', 'signed_early'] as const
export type Outcome = (typeof outcomes)[number]

export const problems = ['short', 'damaged', 'refused'] as const
export type Problem = (typeof problems)[number]

export interface InvoicedLine {
  id: string
  quantity: Thousandths
}

/** What was said of a line that did not arrive whole. */
export interface LineMark {
  problem: Problem
  /** How much did arrive, when it came short. */
  delivered: Thousandths
  reason: string
}

export interface LineProblem {
  invoiceItemId: string
  problem: Problem
  deliveredQuantity: Thousandths
  reason: string
}

/** Short means less than was invoiced came, and possibly none. */
export function isMarkComplete(line: InvoicedLine, mark: LineMark | undefined): boolean {
  if (!mark) return false
  return mark.problem !== 'short' || (Number.isSafeInteger(mark.delivered) && mark.delivered >= 0 && mark.delivered < line.quantity)
}

/** The lines that did not arrive whole. */
export function lineProblems(lines: readonly InvoicedLine[], arrived: ReadonlySet<string>, marks: Readonly<Record<string, LineMark>>): LineProblem[] {
  return lines.flatMap(({ id }) => {
    const mark = marks[id]
    if (arrived.has(id) || !mark) return []
    return [{ invoiceItemId: id, problem: mark.problem, deliveredQuantity: mark.problem === 'short' ? mark.delivered : 0, reason: mark.reason.trim() }]
  })
}

/**
 * What may be signed now: nothing; what arrived; or either, the person saying whether it was
 * delivered (owner, 2026-12-04). Once signed before delivery, its arrival is recorded under that
 * signature: by the office or the driver any day, by the client from the delivery day.
 */
export type MaySign = 'nothing' | 'arrival' | 'either'

export function maySign(
  { status, issued, deliveryDate, signedEarly }: { status: OrderStatus; issued: boolean; deliveryDate: IsoDate; signedEarly: boolean },
  { role, clientSigning, today }: { role: 'staff' | 'client'; clientSigning: boolean; today: IsoDate },
): MaySign {
  if (!issued || status !== 'confirmed') return 'nothing'
  if (role === 'client' && !clientSigning) return 'nothing'
  if (!signedEarly) return 'either'
  return role === 'staff' || today >= deliveryDate ? 'arrival' : 'nothing'
}

/**
 * The signature on the invoice issued now, given before it was delivered: the order waits for its
 * delivery to be recorded, under that signature. One given before the order was last confirmed
 * went with an invoice voided or revised since, and counts no more.
 */
export function signatureAhead<T extends { outcome: Outcome; signedAt: string }>(order: { status: OrderStatus; confirmedAt?: string; signed?: readonly T[] }): T | undefined {
  if (order.status !== 'confirmed' || !order.confirmedAt) return undefined
  const since = order.confirmedAt
  return order.signed?.filter(({ outcome, signedAt }) => outcome === 'signed_early' && signedAt >= since).at(-1)
}
