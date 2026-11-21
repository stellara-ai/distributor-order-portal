/**
 * Order rules shared by the browser and the Edge Functions. Pure, no I/O.
 *
 * The browser shows the same total the server will charge because both run
 * these functions on prices that came from the database.
 */

import { type Cents, lineAmount, sumCents, type Thousandths } from './money.ts'

export interface OrderLineAmounts {
  /** Null when the business has not priced the product for this client yet. */
  unitPrice: Cents | null
  quantity: Thousandths
}

export interface OrderSummary {
  /** Lines with a quantity above zero. */
  productCount: number
  /** The sum of the priced lines. Unpriced lines are never estimated. */
  total: Cents
  /** Lines ordered without a price; the office prices them before invoicing. */
  unpricedCount: number
}

export function summarizeOrder(lines: readonly OrderLineAmounts[]): OrderSummary {
  const ordered = lines.filter((line) => line.quantity > 0)
  const priced = ordered.filter((line): line is { unitPrice: Cents; quantity: Thousandths } => line.unitPrice !== null)
  return {
    productCount: ordered.length,
    total: sumCents(priced.map((line) => lineAmount(line.unitPrice, line.quantity))),
    unpricedCount: ordered.length - priced.length,
  }
}

/**
 * A sent order's products and the requests the office has priced. A request the
 * office has not priced stays out of the count and the total, as it always was.
 */
export function summarizeSentOrder(order: {
  lines: readonly OrderLineAmounts[]
  requests: readonly { unitPrice?: Cents | null; quantity: Thousandths }[]
}): OrderSummary {
  const pricedRequests = order.requests.flatMap((request) =>
    request.unitPrice === null || request.unitPrice === undefined ? [] : [{ unitPrice: request.unitPrice, quantity: request.quantity }],
  )
  return summarizeOrder([...order.lines, ...pricedRequests])
}

/** A calendar day written YYYY-MM-DD, in the business's own time zone. */
export type IsoDate = string

/** 0 is Sunday, 6 is Saturday, as in `Date.getUTCDay`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function parseIsoDate(text: IsoDate): Date {
  const match = ISO_DATE.exec(text)
  if (match) {
    const [, year, month, day] = match.map(Number) as [number, number, number, number]
    const date = new Date(Date.UTC(year, month - 1, day))
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      return date
    }
  }
  throw new RangeError(`Not a calendar day: "${text}"`)
}

/** Whole days from one calendar day to a later one; negative when `to` is earlier. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000)
}

/**
 * The delivery days an order placed today may ask for, soonest first. The first
 * is the default. With no cutoff time, the soonest is the next delivery day after today.
 */
export function deliveryDateChoices(today: IsoDate, deliveryWeekdays: readonly Weekday[], count: number): IsoDate[] {
  const day = parseIsoDate(today)
  if (deliveryWeekdays.length === 0) return []
  const choices: IsoDate[] = []
  while (choices.length < count) {
    day.setUTCDate(day.getUTCDate() + 1)
    if (deliveryWeekdays.includes(day.getUTCDay() as Weekday)) {
      choices.push(day.toISOString().slice(0, 10))
    }
  }
  return choices
}
