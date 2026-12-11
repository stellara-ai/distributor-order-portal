/**
 * "Your usual": the products a location orders often, built from its own order history.
 * Pure, so the server and the tests compute the same list.
 */

import type { Thousandths } from './money.ts'
import { daysBetween, type IsoDate } from './ordering.ts'

/**
 * Which products a location orders often enough to be its usual (owner, 2026-12-11): ordered on at least
 * `sharePercent` of its last `lookBack` order days, and on at least `atLeast` of them, and on one of the last
 * `recent`. A share of the days it has, so a new location has a list from its second order day.
 *
 * Replayed on two months of one business's invoices (90 orders, 5 locations): about 32 products holding
 * 61% of the next order, 56% of the list used. The old rule, every product of the last four weeks, listed
 * about 68 with 37% used. Rules from each product's own rhythm, or a smoothed confidence, did no better.
 */
export interface UsualRule {
  lookBack: number
  sharePercent: number
  atLeast: number
  recent: number
}

export const USUAL_RULE: UsualRule = { lookBack: 10, sharePercent: 40, atLeast: 2, recent: 4 }

export interface PastOrderLines {
  /** The day the order was placed, in the business's time zone. */
  orderedOn: IsoDate
  lines: readonly { productId: string; quantity: Thousandths }[]
}

export interface UsualProduct {
  productId: string
  /**
   * The quantity ordered most often on those order days. A day's orders are added up and count once.
   * Between quantities ordered equally often, the more recent.
   */
  usualQuantity: Thousandths
}

export function usualFromHistory(history: readonly PastOrderLines[], today: IsoDate, rule: UsualRule = USUAL_RULE): UsualProduct[] {
  // Each order day before today, newest first, with what was ordered on it added up.
  const days = new Map<IsoDate, Map<string, Thousandths>>()
  for (const order of history) {
    if (daysBetween(order.orderedOn, today) <= 0) continue
    for (const line of order.lines) {
      if (line.quantity <= 0) continue
      const day = days.get(order.orderedOn) ?? new Map<string, Thousandths>()
      day.set(line.productId, (day.get(line.productId) ?? 0) + line.quantity)
      days.set(order.orderedOn, day)
    }
  }
  const looked = [...days].sort(([a], [b]) => b.localeCompare(a)).slice(0, rule.lookBack)
  const needed = Math.max(rule.atLeast, Math.ceil((rule.sharePercent * looked.length) / 100))
  const recent = new Set(looked.slice(0, rule.recent).flatMap(([, lines]) => [...lines.keys()]))

  const byProduct = new Map<string, Map<IsoDate, Thousandths>>()
  for (const [day, lines] of looked) {
    for (const [productId, quantity] of lines) {
      const seen = byProduct.get(productId) ?? new Map<IsoDate, Thousandths>()
      seen.set(day, quantity)
      byProduct.set(productId, seen)
    }
  }
  return [...byProduct]
    .filter(([productId, seen]) => seen.size >= needed && recent.has(productId))
    .map(([productId, seen]) => ({ productId, usualQuantity: mostOften(seen) }))
}

function mostOften(days: ReadonlyMap<IsoDate, Thousandths>): Thousandths {
  const seen = new Map<Thousandths, { times: number; latest: IsoDate }>()
  for (const [day, quantity] of days) {
    const entry = seen.get(quantity)
    if (!entry) seen.set(quantity, { times: 1, latest: day })
    else {
      entry.times += 1
      if (day > entry.latest) entry.latest = day
    }
  }
  let best: { quantity: Thousandths; times: number; latest: IsoDate } | undefined
  for (const [quantity, { times, latest }] of seen) {
    if (!best || times > best.times || (times === best.times && latest > best.latest)) best = { quantity, times, latest }
  }
  // A product is only here because it was ordered on at least one day.
  if (!best) throw new Error('A usual product has no day it was ordered')
  return best.quantity
}
