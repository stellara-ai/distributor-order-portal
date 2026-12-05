/**
 * A chef asks the office to cancel a whole order, until it is invoiced; the office
 * cancels it or keeps it. The office may also cancel a sent order itself, saying why. Until it answers, the order stays as it is and cannot be
 * invoiced. Every step may be repeated safely. Pure, no I/O.
 */

import { type OrderStatus, OrderStatusError } from './orderStatus.ts'

export interface CancelRequest {
  /** When it was asked, as an ISO timestamp. */
  at: string
  /** Who asked. */
  by: string
  /** When the office answered that it keeps the order. The chef then calls the office. */
  keptAt?: string
}

interface Order {
  status: OrderStatus
  revision: number
  cancelRequest?: CancelRequest
  /** Why the business canceled it itself; absent when the customer asked. */
  cancelReason?: string
}

/** Asked, and the office has not answered yet. */
export function cancelAsked(order: Pick<Order, 'status' | 'cancelRequest'>): boolean {
  return order.status === 'sent' && order.cancelRequest !== undefined && order.cancelRequest.keptAt === undefined
}

/** A chef may ask once: after the office has kept the order, they call. */
export function canAskToCancel(order: Pick<Order, 'status' | 'cancelRequest'>): boolean {
  return order.status === 'sent' && order.cancelRequest === undefined
}

export function askToCancel<O extends Order>(order: O, { at, by }: { at: string; by: string }): O {
  if (cancelAsked(order)) return order
  if (!canAskToCancel(order)) throw new OrderStatusError(order.status, 'asked to be canceled')
  return { ...order, cancelRequest: { at, by }, revision: order.revision + 1 }
}

/** The chef changes their mind before the office answers. */
export function withdrawCancel<O extends Order>(order: O): O {
  if (order.status === 'sent' && order.cancelRequest === undefined) return order
  if (!cancelAsked(order)) throw new OrderStatusError(order.status, 'kept by the chef')
  const kept: O = { ...order, revision: order.revision + 1 }
  delete kept.cancelRequest
  return kept
}

/** The office agrees. Only an order the kitchen asked to cancel. */
export function cancelOrder<O extends Order>(order: O): O {
  if (order.status === 'canceled') return order
  if (!cancelAsked(order)) throw new OrderStatusError(order.status, 'canceled')
  return { ...order, status: 'canceled', revision: order.revision + 1 }
}

/** The office keeps the order: the chef is told, and the order goes on as it was. */
export function keepOrder<O extends Order>(order: O, at: string): O {
  if (order.cancelRequest?.keptAt !== undefined) return order
  if (!cancelAsked(order) || !order.cancelRequest) throw new OrderStatusError(order.status, 'kept')
  return { ...order, cancelRequest: { ...order.cancelRequest, keptAt: at }, revision: order.revision + 1 }
}

/**
 * The business cancels an order itself (out of stock, the customer called), saying why if it wants,
 * at any point before it is canceled: an invoice issued for it is voided with the same reason, one waiting out its
 * time to undo is never issued (the database does both). A cancel the customer asked for is answered
 * with `cancelOrder`. Done again, it changes nothing.
 */
export function cancelByBusiness<O extends Order>(order: O, reason?: string): O {
  if (order.status === 'canceled') return order
  const canceled: O = { ...order, status: 'canceled', revision: order.revision + 1 }
  if (reason) canceled.cancelReason = reason
  else delete canceled.cancelReason
  return canceled
}
