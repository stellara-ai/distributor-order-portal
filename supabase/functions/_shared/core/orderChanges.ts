/**
 * The office's changes to an order's lines: a new quantity, a removal with its
 * reason, or a price for a line that had none. What the chef ordered is always
 * kept beside the change, so nothing is changed without keeping the original.
 * Pure, no I/O; the browser and the use cases share these rules.
 */

import { type CancelRequest, cancelAsked } from './cancelRequest.ts'
import type { Cents, Thousandths } from './money.ts'
import { type OrderStatus, OrderStatusError } from './orderStatus.ts'

/**
 * Why the office removed a line. `outOfStock` reads "Not available"; `substitution` means another
 * product was sent instead; `chefAsked` reads "Canceled by client" (the stored name is kept).
 */
export const removalReasons = ['outOfStock', 'substitution', 'chefAsked', 'other'] as const
export type RemovalReason = (typeof removalReasons)[number]

/** How a line differs from what the chef sent. */
export interface LineChange {
  /** The quantity the chef ordered. */
  originalQuantity: Thousandths
  /** Why the line was removed; only when its quantity is now zero. */
  reason?: RemovalReason
  /** When the office made the change, as an ISO timestamp. */
  changedAt: string
}

/** A line the office added: when, and the id of the line it is sent instead of. */
export interface AddedByOffice {
  at: string
  substitutes?: string
}

/** A product line or a request: anything with a quantity the office can change. */
export interface EditableLine {
  quantity: Thousandths
  /** Null or absent until someone prices it. */
  unitPrice?: Cents | null
  change?: LineChange
  /** Set when the office added the line: the kitchen never asked for it. */
  added?: AddedByOffice
}

export interface LineEdit {
  quantity: Thousandths
  /** Needed when the quantity is zero. */
  reason?: RemovalReason
  /** Only for a line that has no price yet. */
  unitPrice?: Cents
}

export class LineEditError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LineEditError'
  }
}

interface Order {
  status: OrderStatus
  cancelRequest?: CancelRequest
  /** Set while its invoice is being corrected. */
  correcting?: unknown
}

/**
 * The office may change an order until it is delivered, but not while the kitchen asks to cancel
 * it; an invoiced one only once its invoice is voided or being revised. A delivered order is final:
 * signed or marked delivered, nothing on it changes (owner, 2026-12-03); the server refuses the rest.
 */
export function canChangeOrder(order: Order): boolean {
  if (order.status === 'canceled' || order.status === 'delivered') return false
  if (order.correcting !== undefined) return true
  return (order.status === 'sent' && !cancelAsked(order)) || order.status === 'confirmed'
}

/** A line sent without a price may be given one even after delivery: no amount was ever agreed. */
export function canPriceLine(order: Order, line: Pick<EditableLine, 'quantity' | 'unitPrice'>): boolean {
  const lacksPrice = line.quantity > 0 && (line.unitPrice === null || line.unitPrice === undefined)
  return lacksPrice && (canChangeOrder(order) || order.status === 'delivered')
}

export function editLine<L extends EditableLine>(order: Order, line: L, edit: LineEdit, changedAt: string): L {
  const onlyPrices = edit.unitPrice !== undefined && edit.quantity === line.quantity
  if (!canChangeOrder(order) && !(onlyPrices && canPriceLine(order, line))) throw new OrderStatusError(order.status, 'changed')
  if (!Number.isSafeInteger(edit.quantity) || edit.quantity < 0) {
    throw new LineEditError('A quantity must be whole thousandths, zero or more.')
  }
  if (edit.quantity === 0 && !edit.reason && !line.added) throw new LineEditError('A removed line needs a reason.')
  if (edit.unitPrice !== undefined) {
    if (line.unitPrice !== null && line.unitPrice !== undefined) {
      throw new LineEditError('This line already has the business’s price.')
    }
    if (!Number.isSafeInteger(edit.unitPrice) || edit.unitPrice <= 0) {
      throw new LineEditError('A price must be whole cents above zero.')
    }
  }

  const originalQuantity = line.change?.originalQuantity ?? line.quantity
  const edited: L = { ...line, quantity: edit.quantity, ...(edit.unitPrice === undefined ? {} : { unitPrice: edit.unitPrice }) }
  delete edited.change
  // The office's own line has no original to keep; at zero the caller takes it off the order.
  if (line.added || edit.quantity === originalQuantity) return edited
  // Only priced: the change already kept stands as it was made.
  if (line.change && edit.quantity > 0 && edit.quantity === line.quantity) return { ...edited, change: line.change } as L
  const change: LineChange =
    edit.quantity === 0 ? { originalQuantity, reason: edit.reason, changedAt } : { originalQuantity, changedAt }
  return { ...edited, change } as L
}

export function orderHasChanges(order: { lines: readonly EditableLine[]; requests: readonly EditableLine[] }): boolean {
  return [...order.lines, ...order.requests].some((line) => line.change !== undefined || line.added !== undefined)
}
