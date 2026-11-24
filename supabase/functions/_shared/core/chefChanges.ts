/**
 * A chef's change to an order already sent, allowed until the office confirms it.
 * The order keeps how it was first sent, so the office sees what changed. A line
 * the office changed or added is the office's: the chef's change never touches it. A day
 * the office chose is the office's too, until the chef chooses another. Pure, no I/O;
 * the browser and the use cases share these rules.
 */

import { type CancelRequest, cancelAsked } from './cancelRequest.ts'
import type { DeliveryTime } from './delivery.ts'
import { askedDay, type MovedByOffice } from './deliveryMove.ts'
import type { Cents, Thousandths } from './money.ts'
import type { AddedByOffice, LineChange } from './orderChanges.ts'
import type { IsoDate } from './ordering.ts'
import { type OrderStatus, OrderStatusError } from './orderStatus.ts'

interface ProductLine {
  productId: string
  unitPrice: Cents | null
  quantity: Thousandths
  change?: LineChange
  added?: AddedByOffice
}

interface RequestLine {
  id: string
  text: string
  quantity: Thousandths
  change?: LineChange
  added?: AddedByOffice
}

/** What a chef decides about an order. */
export interface OrderContents<L, R> {
  deliveryDate: IsoDate
  /** Set when the day is the office's, not the chef's. */
  moved?: MovedByOffice
  /** Absent means any time that day. */
  deliveryTime?: DeliveryTime
  note: string
  lines: L[]
  requests: R[]
}

export interface ChefChange<L, R> {
  /** When the last change was made, as an ISO timestamp. */
  at: string
  /** Who made it. */
  by: string
  /** The order as it was first sent, kept through every later change. */
  before: OrderContents<L, R>
}

export interface ChangeableOrder<L, R> extends OrderContents<L, R> {
  status: OrderStatus
  /** Goes up with every change to the order, by the chef or the office. */
  revision: number
  chefChange?: ChefChange<L, R>
  cancelRequest?: CancelRequest
}

/** What the chef wants the order to be. Prices are never part of it. */
export interface WantedOrder {
  /** The order's revision as the chef last saw it. */
  revision: number
  deliveryDate: IsoDate
  deliveryTime?: DeliveryTime
  note: string
  lines: { productId: string; quantity: Thousandths }[]
  requests: { id: string; text: string; quantity: Thousandths }[]
}

/** The order changed since the person last saw it: nothing is done until they have seen it again. */
export class StaleOrderError extends Error {
  constructor(message = 'The order changed since it was last seen.') {
    super(message)
    this.name = 'StaleOrderError'
  }
}

export class ChefChangeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ChefChangeError'
  }
}

/** Refuses anything asked of a version of the order that is no longer the current one. */
export function assertSeen(order: { revision: number }, revision: number): void {
  if (order.revision !== revision) throw new StaleOrderError()
}

export function canChefChange(status: OrderStatus): boolean {
  return status === 'sent'
}

/** What the chef asked for on a line, whatever the office made of it: nothing, on a line the office added. */
export function asked(line: { quantity: Thousandths; change?: LineChange; added?: AddedByOffice }): Thousandths {
  return line.added ? 0 : line.change?.originalQuantity ?? line.quantity
}

function contentsOf<L, R>(order: OrderContents<L, R>): OrderContents<L, R> {
  const { deliveryTime, note, lines, requests } = order
  return { deliveryDate: askedDay(order), ...(deliveryTime ? { deliveryTime } : {}), note, lines, requests }
}

export function sameDeliveryTime(a: DeliveryTime | undefined, b: DeliveryTime | undefined): boolean {
  if (!a || !b) return a === b
  if (a.kind === 'exact') return b.kind === 'exact' && a.at === b.at
  return b.kind === 'period' && a.period === b.period && a.from === b.from && a.to === b.to
}

export interface OrderDifferences<L, R> {
  /** Products the chef added (from 0), took out (to 0) or asked more or less of. */
  lines: { line: L; from: Thousandths; to: Thousandths }[]
  requests: { request: R; from: Thousandths; to: Thousandths }[]
  day?: { from: IsoDate; to: IsoDate }
  /** Either end may be any time, which is undefined. */
  time?: { from: DeliveryTime | undefined; to: DeliveryTime | undefined }
  note: boolean
}

function quantityDifferences<T extends { quantity: Thousandths; change?: LineChange; added?: AddedByOffice }>(
  before: readonly T[],
  after: readonly T[],
  idOf: (item: T) => string,
): { item: T; from: Thousandths; to: Thousandths }[] {
  const earlier = new Map(before.map((item) => [idOf(item), item]))
  const later = new Map(after.map((item) => [idOf(item), item]))
  return [...new Set([...earlier.keys(), ...later.keys()])].flatMap((id) => {
    const was = earlier.get(id)
    const is = later.get(id)
    const item = is ?? was
    const from = was ? asked(was) : 0
    const to = is ? asked(is) : 0
    return item && from !== to ? [{ item, from, to }] : []
  })
}

/** What the chef changed between two versions. The office's own changes are not differences. */
export function orderDifferences<L extends ProductLine, R extends RequestLine>(
  before: OrderContents<L, R>,
  after: OrderContents<L, R>,
): OrderDifferences<L, R> {
  return {
    lines: quantityDifferences(before.lines, after.lines, (line) => line.productId).map(({ item, ...rest }) => ({ line: item, ...rest })),
    requests: quantityDifferences(before.requests, after.requests, (request) => request.id).map(({ item, ...rest }) => ({ request: item, ...rest })),
    ...(askedDay(before) === askedDay(after) ? {} : { day: { from: askedDay(before), to: askedDay(after) } }),
    ...(sameDeliveryTime(before.deliveryTime, after.deliveryTime) ? {} : { time: { from: before.deliveryTime, to: after.deliveryTime } }),
    note: before.note !== after.note,
  }
}

function anyDifference<L, R>(differences: OrderDifferences<L, R>): boolean {
  const { lines, requests, day, time, note } = differences
  return lines.length > 0 || requests.length > 0 || day !== undefined || time !== undefined || note
}

/**
 * The order as the chef wants it. A product already on it keeps the price it was
 * ordered at; one added now, or never priced, takes today's. Asking for the order
 * exactly as it is changes nothing.
 *
 * `newLine` builds a line from today's catalog, or gives undefined for a product the
 * business does not list; the caller has checked the day and the time.
 */
export function applyChefChange<L extends ProductLine, R extends RequestLine, O extends ChangeableOrder<L, R>>(
  order: O & ChangeableOrder<L, R>,
  wanted: WantedOrder,
  { newLine, newRequest, at, by }: {
    newLine: (productId: string, quantity: Thousandths) => L | undefined
    newRequest: (request: WantedOrder['requests'][number]) => R
    at: string
    by: string
  },
): O {
  if (!canChefChange(order.status) || cancelAsked(order)) throw new OrderStatusError(order.status, 'changed by the chef')
  assertSeen(order, wanted.revision)
  for (const { quantity } of [...wanted.lines, ...wanted.requests]) {
    if (!Number.isSafeInteger(quantity) || quantity < 0) throw new ChefChangeError('A quantity must be whole thousandths, zero or more.')
  }

  const lineQuantities = new Map(wanted.lines.map((line) => [line.productId, line.quantity]))
  const held = order.lines.flatMap((line): L[] => {
    if (line.change || line.added) return [line]
    const quantity = lineQuantities.get(line.productId) ?? 0
    if (quantity === 0) return []
    return [{ ...line, quantity, unitPrice: line.unitPrice ?? newLine(line.productId, quantity)?.unitPrice ?? null }]
  })
  const onOrder = new Set(order.lines.map((line) => line.productId))
  const added = [...lineQuantities].flatMap(([productId, quantity]): L[] => {
    if (onOrder.has(productId) || quantity === 0) return []
    const line = newLine(productId, quantity)
    if (!line) throw new ChefChangeError(`The business does not list the product ${productId}.`)
    return [line]
  })

  const wantedRequests = new Map(wanted.requests.map((request) => [request.id, request]))
  const heldRequests = order.requests.flatMap((request): R[] => {
    if (request.change || request.added) return [request]
    const quantity = wantedRequests.get(request.id)?.quantity ?? 0
    return quantity === 0 ? [] : [{ ...request, quantity }]
  })
  const onOrderRequests = new Set(order.requests.map((request) => request.id))
  const addedRequests = [...wantedRequests.values()]
    .filter((request) => !onOrderRequests.has(request.id) && request.quantity > 0)
    .map(newRequest)

  const contents: OrderContents<L, R> = {
    deliveryDate: wanted.deliveryDate,
    ...(order.moved && wanted.deliveryDate === order.deliveryDate ? { moved: order.moved } : {}),
    ...(wanted.deliveryTime ? { deliveryTime: wanted.deliveryTime } : {}),
    note: wanted.note,
    lines: [...held, ...added],
    requests: [...heldRequests, ...addedRequests],
  }
  if (![...contents.lines, ...contents.requests].some((line) => line.quantity > 0)) {
    throw new ChefChangeError('An order needs at least one product or request.')
  }
  if (order.deliveryDate === contents.deliveryDate && !anyDifference(orderDifferences(order, contents))) return order

  const before = order.chefChange?.before ?? contentsOf(order)
  const changed: O = { ...order, ...contents, revision: order.revision + 1 }
  if (!wanted.deliveryTime) delete changed.deliveryTime
  if (!contents.moved) delete changed.moved
  // Back to how it was first sent: there is nothing left to point out.
  if (anyDifference(orderDifferences(before, contents))) changed.chefChange = { at, by, before }
  else delete changed.chefChange
  return changed
}
