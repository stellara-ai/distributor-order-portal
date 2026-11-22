/**
 * The office's changes to an order's lines: a new quantity, a removal with its
 * reason, or a price for a line that had none. What the chef ordered is always
 * kept beside the change, so nothing is changed without keeping the original.
 * Pure, no I/O; the browser and the use cases share these rules.
 */

import type { Cents, Thousandths } from './money.ts'
import { type OrderStatus, OrderStatusError } from './orderStatus.ts'

/**
 * Why the office removed a line. `outOfStock` reads "Not available"; `substitution` means another
 * product was sent instead; `chefAsked` reads "Canceled by customer" (the stored name is kept).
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

/** A product line or a request: anything with a quantity the office can change. */
export interface EditableLine {
  quantity: Thousandths
  /** Null or absent until someone prices it. */
  unitPrice?: Cents | null
  change?: LineChange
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

/** The office may change an order until it is delivered; after that, changes go through a credit memo. */
export function canChangeOrder(status: OrderStatus): boolean {
  return status === 'sent' || status === 'confirmed'
}

export function editLine<L extends EditableLine>(status: OrderStatus, line: L, edit: LineEdit, changedAt: string): L {
  if (!canChangeOrder(status)) throw new OrderStatusError(status, 'changed')
  if (!Number.isSafeInteger(edit.quantity) || edit.quantity < 0) {
    throw new LineEditError('A quantity must be whole thousandths, zero or more.')
  }
  if (edit.quantity === 0 && !edit.reason) throw new LineEditError('A removed line needs a reason.')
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
  if (edit.quantity === originalQuantity) return edited
  const change: LineChange =
    edit.quantity === 0 ? { originalQuantity, reason: edit.reason, changedAt } : { originalQuantity, changedAt }
  return { ...edited, change } as L
}

export function orderHasChanges(order: { lines: readonly EditableLine[]; requests: readonly EditableLine[] }): boolean {
  return [...order.lines, ...order.requests].some((line) => line.change !== undefined)
}
