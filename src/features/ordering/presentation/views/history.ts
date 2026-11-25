/**
 * A location's orders as the chef reads them: what is on its way, then what came
 * before. Upcoming is anything not yet delivered nor canceled, soonest first, by day. Past is newest
 * first, by month, and starts with the last two months; older orders wait behind
 * "Show older".
 */

import type { IsoDate } from '@core/ordering'

import type { PastOrder } from '../../model'

export interface MonthGroup {
  /** YYYY-MM of the delivery day. */
  month: string
  orders: PastOrder[]
}

export interface DayGroup {
  day: IsoDate
  orders: PastOrder[]
}

export interface SplitHistory {
  upcoming: PastOrder[]
  upcomingDays: DayGroup[]
  pastMonths: MonthGroup[]
  /** Past orders left out until the chef asks for them. */
  olderCount: number
}

const MONTHS_SHOWN = 2

/** Still to be delivered. */
export function isOpen(order: PastOrder): boolean {
  return order.status !== 'delivered' && order.status !== 'canceled'
}

function monthsBefore(today: IsoDate, months: number): IsoDate {
  const [year, month, day] = today.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1 - months, day)).toISOString().slice(0, 10)
}

export function splitHistory(orders: readonly PastOrder[], today: IsoDate, options: { showOlder?: boolean } = {}): SplitHistory {
  const isUpcoming = (order: PastOrder) => isOpen(order) && order.deliveryDate >= today

  const upcoming = orders
    .filter(isUpcoming)
    .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate) || a.sentAt.localeCompare(b.sentAt))

  const past = orders
    .filter((order) => !isUpcoming(order))
    .sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate) || b.sentAt.localeCompare(a.sentAt))

  const upcomingDays: DayGroup[] = []
  for (const order of upcoming) {
    const last = upcomingDays.at(-1)
    if (last?.day === order.deliveryDate) last.orders.push(order)
    else upcomingDays.push({ day: order.deliveryDate, orders: [order] })
  }

  const cutoff = monthsBefore(today, MONTHS_SHOWN)
  const shown = options.showOlder ? past : past.filter((order) => order.deliveryDate >= cutoff)

  const pastMonths: MonthGroup[] = []
  for (const order of shown) {
    const month = order.deliveryDate.slice(0, 7)
    const last = pastMonths.at(-1)
    if (last?.month === month) last.orders.push(order)
    else pastMonths.push({ month, orders: [order] })
  }

  return { upcoming, upcomingDays, pastMonths, olderCount: past.length - shown.length }
}

/**
 * The orders the office already has for a delivery day and has not delivered yet,
 * newest first. A new order for that day would be another delivery of its own, so
 * the review screen says so before it is sent.
 */
export function ordersDueOn(history: readonly PastOrder[], day: IsoDate | undefined): PastOrder[] {
  if (!day) return []
  return history
    .filter((order) => order.deliveryDate === day && isOpen(order))
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
}
