/**
 * Changing a sent order on this device: what the order holds as a draft holds it,
 * whether the chef changed anything, and how the chef's changes meet someone else's.
 */

import { asked } from '@core/chefChanges'
import { choiceOf, type DeliveryTimeChoice, sameChoice } from '@core/delivery'
import type { Thousandths } from '@core/money'

import type { PastOrder } from '@/shared/orderTypes'
import type { Product } from './index'

/** The part of a draft that becomes the order. */
export interface DraftContents {
  quantities: Record<string, Thousandths>
  requests: { id: string; text: string; quantity: Thousandths }[]
  deliveryDate: string | null
  deliveryTime: DeliveryTimeChoice | null
  note: string
}

export function contentsOf(order: PastOrder): DraftContents {
  return {
    quantities: Object.fromEntries(order.lines.filter((line) => line.quantity > 0).map((line) => [line.productId, line.quantity])),
    requests: order.requests.filter((request) => request.quantity > 0).map(({ id, text, quantity }) => ({ id, text, quantity })),
    deliveryDate: order.deliveryDate,
    deliveryTime: choiceOf(order.deliveryTime),
    note: order.note,
  }
}

/** The products a chef asked for on an order and how many, as the chef sent it: what "Order again" repeats, whatever the office changed, removed or sent instead. */
export function askedQuantities(order: PastOrder): Record<string, Thousandths> {
  return Object.fromEntries(order.lines.map((line) => [line.productId, asked(line)]).filter(([, quantity]) => quantity !== 0))
}

const requestQuantities = (contents: DraftContents): Record<string, Thousandths> =>
  Object.fromEntries(contents.requests.map(({ id, quantity }) => [id, quantity]))

function sameQuantities(a: Record<string, Thousandths>, b: Record<string, Thousandths>): boolean {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((id) => (a[id] ?? 0) === (b[id] ?? 0))
}

export function sameContents(a: DraftContents, b: DraftContents): boolean {
  return (
    sameQuantities(a.quantities, b.quantities) &&
    sameQuantities(requestQuantities(a), requestQuantities(b)) &&
    a.deliveryDate === b.deliveryDate &&
    sameChoice(a.deliveryTime, b.deliveryTime) &&
    a.note.trim() === b.note.trim()
  )
}

/**
 * The order changed while the chef had it open. What the chef changed stays; the rest
 * follows the order as it is now; a line the office changed is the office's.
 */
export function mergeContents(mine: DraftContents, base: DraftContents, order: PastOrder): DraftContents {
  const latest = contentsOf(order)
  const pick = <T>(own: T, was: T, now: T, same: (a: T, b: T) => boolean = Object.is) => (same(own, was) ? now : own)

  const held = new Set(heldByOffice(order))
  const quantities: Record<string, Thousandths> = {}
  for (const id of new Set([...Object.keys(latest.quantities), ...Object.keys(mine.quantities), ...Object.keys(base.quantities)])) {
    const now = latest.quantities[id] ?? 0
    const quantity = held.has(id) ? now : pick(mine.quantities[id] ?? 0, base.quantities[id] ?? 0, now)
    if (quantity > 0) quantities[id] = quantity
  }

  const [own, was, now] = [mine, base, latest].map(requestQuantities) as [Record<string, number>, Record<string, number>, Record<string, number>]
  const texts = new Map([...mine.requests, ...latest.requests].map((request) => [request.id, request.text]))
  const requests = [...texts].flatMap(([id, text]) => {
    const quantity = held.has(id) ? (now[id] ?? 0) : pick(own[id] ?? 0, was[id] ?? 0, now[id] ?? 0)
    return quantity > 0 ? [{ id, text, quantity }] : []
  })

  return {
    quantities,
    requests,
    deliveryDate: pick(mine.deliveryDate, base.deliveryDate, latest.deliveryDate),
    deliveryTime: pick(mine.deliveryTime, base.deliveryTime, latest.deliveryTime, sameChoice),
    note: pick(mine.note, base.note, latest.note, (a, b) => a.trim() === b.trim()),
  }
}

/** A new order added to a sent one: the quantities add up, the requests and the note join. The day and time stay the sent order's. */
export function addContents(order: DraftContents, more: DraftContents): DraftContents {
  const quantities = { ...order.quantities }
  for (const [id, quantity] of Object.entries(more.quantities)) quantities[id] = (quantities[id] ?? 0) + quantity
  return {
    ...order,
    quantities,
    requests: [...order.requests, ...more.requests.filter((request) => request.quantity > 0)],
    note: [order.note, more.note].map((note) => note.trim()).filter(Boolean).join('\n'),
  }
}

/** The products and requests the office changed or added on the order, by id. The chef's change leaves them as they are. */
export function heldByOffice(order: PastOrder): string[] {
  return [
    ...order.lines.filter((line) => line.change || line.added).map((line) => line.productId),
    ...order.requests.filter((request) => request.change || request.added).map((request) => request.id),
  ]
}

/**
 * The catalog as an order being changed sees it: what is on the order keeps the price
 * it was ordered at, and stays even if the business no longer lists it.
 */
export function productsWithOrder(products: readonly Product[], order: PastOrder): Product[] {
  const lines = new Map(order.lines.map((line) => [line.productId, line]))
  const listed = new Set(products.map((product) => product.id))
  return [
    ...products.map((product) => ({ ...product, unitPrice: lines.get(product.id)?.unitPrice ?? product.unitPrice })),
    ...order.lines
      .filter((line) => !listed.has(line.productId))
      .map((line) => ({ id: line.productId, name: line.name, unit: line.unit, categoryId: '', unitPrice: line.unitPrice })),
  ]
}
