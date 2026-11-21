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
  /** The quantity on the most recent day it was ordered, added up across that day's orders. */
  lastQuantity: Thousandths
}

export function usualFromHistory(
  history: readonly PastOrderLines[],
  today: IsoDate,
  windowDays: number = USUAL_WINDOW_DAYS,
): UsualProduct[] {
  const latest = new Map<string, { day: IsoDate; quantity: Thousandths }>()
  for (const order of history) {
    const age = daysBetween(order.orderedOn, today)
    if (age <= 0 || age > windowDays) continue
    for (const line of order.lines) {
      if (line.quantity <= 0) continue
      const seen = latest.get(line.productId)
      if (!seen || order.orderedOn > seen.day) {
        latest.set(line.productId, { day: order.orderedOn, quantity: line.quantity })
      } else if (order.orderedOn === seen.day) {
        seen.quantity += line.quantity
      }
    }
  }
  return [...latest].map(([productId, { quantity }]) => ({ productId, lastQuantity: quantity }))
}
