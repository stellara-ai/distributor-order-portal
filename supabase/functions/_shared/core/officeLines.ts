/**
 * Products the office adds to an order: one the kitchen forgot, or one sent instead of
 * another. What the kitchen asked for stays on the order, removed as a substitution, and
 * the added line says what it stands for. Pure, no I/O.
 */

import type { CancelRequest } from './cancelRequest.ts'
import type { Cents, Thousandths } from './money.ts'
import { type AddedByOffice, canChangeOrder, type EditableLine, editLine, LineEditError } from './orderChanges.ts'
import { type OrderStatus, OrderStatusError } from './orderStatus.ts'

interface ProductLine extends EditableLine {
  productId: string
  unitPrice: Cents | null
}

interface RequestLine extends EditableLine {
  id: string
  text: string
}

interface Order<L, R> {
  status: OrderStatus
  cancelRequest?: CancelRequest
  lines: L[]
  requests: R[]
}

/** Which line of an order: a catalog product or something written in. */
export type LineTarget = { kind: 'product'; productId: string } | { kind: 'request'; requestId: string }

/** The id a line goes by within its order. */
export function lineId(target: LineTarget): string {
  return target.kind === 'product' ? target.productId : target.requestId
}

export interface NewOfficeLine<L, R> {
  /** A line of the catalog, or one written in, with its price read by the caller. Never both. */
  line?: L
  request?: R
  quantity: Thousandths
  /** The line it is sent instead of. */
  substitutes?: LineTarget
}

/**
 * The order with the line added. In place of another, that one is removed with the reason
 * Substitution, whatever its quantity was, and the new one follows it.
 */
export function addOfficeLine<L extends ProductLine, R extends RequestLine, O extends Order<L, R>>(
  order: O & Order<L, R>,
  { line, request, quantity, substitutes }: NewOfficeLine<L, R>,
  at: string,
): O {
  if (!canChangeOrder(order)) throw new OrderStatusError(order.status, 'changed')
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new LineEditError('A quantity must be whole thousandths above zero.')
  if ((line === undefined) === (request === undefined)) throw new LineEditError('One product is added at a time.')
  if (line && order.lines.some((item) => item.productId === line.productId)) {
    throw new LineEditError(`The order already has the product ${line.productId}.`)
  }
  if (request && request.text.trim() === '') throw new LineEditError('A product written in needs a name.')

  const price = (line ?? request)?.unitPrice
  if (price !== null && price !== undefined && (!Number.isSafeInteger(price) || price <= 0)) {
    throw new LineEditError('A price must be whole cents above zero.')
  }

  const replaced = substitutes && lineId(substitutes)
  const isReplaced = (item: L | R) => ('productId' in item ? substitutes?.kind === 'product' && item.productId === replaced : substitutes?.kind === 'request' && item.id === replaced)
  if (substitutes && ![...order.lines, ...order.requests].some((item) => isReplaced(item) && item.quantity > 0 && !item.added)) {
    throw new LineEditError('The line to substitute is not on the order.')
  }
  const without = <T extends L | R>(items: T[]): T[] =>
    items.map((item) => (isReplaced(item) ? editLine(order, item, { quantity: 0, reason: 'substitution' }, at) : item))

  const added: AddedByOffice = { at, ...(replaced ? { substitutes: replaced } : {}) }
  return {
    ...order,
    lines: [...without(order.lines), ...(line ? [{ ...line, quantity, added }] : [])],
    requests: [...without(order.requests), ...(request ? [{ ...request, text: request.text.trim(), quantity, added }] : [])],
  }
}
