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
 * The office takes back a confirmation it just made (the Undo on the notice that
 * follows Confirm). Like confirming, doing it again is harmless. A delivered order
 * is past undoing: changes to it go through a credit memo.
 */
export function undoConfirm(status: OrderStatus): { status: OrderStatus; changed: boolean } {
  if (status === 'confirmed') return { status: 'sent', changed: true }
  if (status === 'sent') return { status, changed: false }
  throw new OrderStatusError(status, 'unconfirmed')
}
