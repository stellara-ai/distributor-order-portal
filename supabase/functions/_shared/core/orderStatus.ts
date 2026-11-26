/**
 * Where an order is in its life, and which moves are allowed. Pure, no I/O.
 * Phase 1A uses sent, confirmed and canceled (see `cancelRequest.ts`); delivered arrives
 * with the driver screens, and is invoiced as well.
 */

export const orderStatuses = ['sent', 'confirmed', 'delivered', 'canceled'] as const
export type OrderStatus = (typeof orderStatuses)[number]

export class OrderStatusError extends Error {
  constructor(readonly from: OrderStatus, readonly action: string) {
    super(`An order that is ${from} cannot be ${action}.`)
    this.name = 'OrderStatusError'
  }
}

/**
 * The office confirms a sent order. Confirming one that is already confirmed is
 * not an error, so a retried request is harmless; `changed` says whether it moved.
 */
export function confirmOrder(status: OrderStatus): { status: OrderStatus; changed: boolean } {
  if (status === 'sent') return { status: 'confirmed', changed: true }
  if (status === 'confirmed') return { status, changed: false }
  throw new OrderStatusError(status, 'confirmed')
}

/**
 * How long the office may take a confirmation back when the order does not say: the business's
 * default wait. The database keeps each order's own end (`undoUntil`), from the business's setting
 * of 0 to 5 minutes; the invoice gets its number when it passes.
 */
export const UNDO_MS = 120_000

export class UndoExpiredError extends Error {
  constructor() {
    super('The time to undo this confirmation has passed.')
    this.name = 'UndoExpiredError'
  }
}

interface Confirmable {
  status: OrderStatus
  /** When it was confirmed, as an ISO timestamp. */
  confirmedAt?: string
  /** Until when it can be taken back, as the database set it when it was confirmed. */
  undoUntil?: string
}

/** Until when a confirmation can be taken back; undefined when there is none to take back. */
export function undoUntil({ status, confirmedAt, undoUntil: until }: Confirmable): string | undefined {
  if (status !== 'confirmed' || confirmedAt === undefined) return undefined
  return until ?? new Date(Date.parse(confirmedAt) + UNDO_MS).toISOString()
}

/**
 * The office takes back a confirmation it just made. Like confirming, doing it again is
 * harmless. Once the time has passed, or the order is delivered, it is past undoing:
 * changes go through its invoice.
 */
export function undoConfirm(order: Confirmable, now: string): { status: OrderStatus; changed: boolean } {
  if (order.status === 'sent') return { status: 'sent', changed: false }
  if (order.status !== 'confirmed') throw new OrderStatusError(order.status, 'unconfirmed')
  const until = undoUntil(order)
  if (until === undefined || Date.parse(now) > Date.parse(until)) throw new UndoExpiredError()
  return { status: 'sent', changed: true }
}
