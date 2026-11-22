/**
 * "Your usual": the products a location orders, built from its own order history.
 * Pure, so the server and the tests compute the same list.
 */

import type { Thousandths } from './money.ts'
import { daysBetween, type IsoDate } from './ordering.ts'

/**
 * How far back the usual list looks. Measured on two months of one business's
 * invoices (2026-11-20): four weeks held 92% of the next order's products in a
 * list of about 66; the last order alone held 43%, and six weeks 95% in about 75.
 */
export const USUAL_WINDOW_DAYS = 28

export interface PastOrderLines {
  /** The day the order was placed, in the business's time zone. */
  orderedOn: IsoDate
  lines: readonly { productId: string; quantity: Thousandths }[]
}

export interface UsualProduct {
  productId: string
  /**
   * The quantity ordered most often in the window. A day's orders are added up and
   * count once. Between quantities ordered equally often, the more recent; so a
   * product never ordered twice at one quantity shows its most recent.
   */
  usualQuantity: Thousandths
}

export function usualFromHistory(
  history: readonly PastOrderLines[],
  today: IsoDate,
  windowDays: number = USUAL_WINDOW_DAYS,
): UsualProduct[] {
  // Per product: what was ordered on each day in the window.
  const byDay = new Map<string, Map<IsoDate, Thousandths>>()
  for (const order of history) {
    const age = daysBetween(order.orderedOn, today)
    if (age <= 0 || age > windowDays) continue
    for (const line of order.lines) {
      if (line.quantity <= 0) continue
      const days = byDay.get(line.productId) ?? new Map<IsoDate, Thousandths>()
      days.set(order.orderedOn, (days.get(order.orderedOn) ?? 0) + line.quantity)
      byDay.set(line.productId, days)
    }
  }
  return [...byDay].map(([productId, days]) => ({ productId, usualQuantity: mostOften(days) }))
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
