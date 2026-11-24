/**
 * How the office's inbox orders, filters and moves through orders. Shared by the
 * desk table and the phone's "Confirm and next", so both follow the same order of
 * work: soonest delivery first, then new before confirmed, then the oldest sent.
 */

import { type Cents, sumCents } from '@core/money'
import { summarizeOrder, summarizeSentOrder } from '@core/ordering'
import { cancelAsked } from '@core/cancelRequest'
import { hasSomethingToInvoice } from '@core/invoicing'
import { orderHasChanges } from '@core/orderChanges'
import type { IsoDate } from '@core/ordering'
import type { OrderStatus } from '@core/orderStatus'

import { dayIn } from '@/shared/dates'
import type { AppLocale } from '@/shared/i18n'
import type { OfficeOrder } from '../../model'

export interface OrderNotes {
  /** Requests to the office: things not in the catalog, priced by the office. */
  requests: number
  /** Products ordered without a price. */
  unpriced: number
}

export function orderNotes(order: OfficeOrder): OrderNotes {
  return {
    // A request the office has priced is settled; one still unpriced needs a look.
    requests: order.requests.filter((request) => request.quantity > 0 && (request.unitPrice === null || request.unitPrice === undefined)).length,
    unpriced: summarizeOrder(order.lines).unpricedCount,
  }
}

/** The order carries a note from the chef that still matters: until it is delivered. Said in the lists, where an order can be confirmed without opening it. */
export function hasChefNote(order: OfficeOrder): boolean {
  return order.note !== '' && order.status !== 'delivered' && order.status !== 'canceled'
}

/** The order's total leaves something out: a product or request with no price yet. */
export function totalIsPartial(order: OfficeOrder): boolean {
  const notes = orderNotes(order)
  return notes.requests > 0 || notes.unpriced > 0
}

/** A new order the office should open before confirming, rather than confirm from the list. */
export function needsALook(order: OfficeOrder): boolean {
  if (order.status !== 'sent') return false
  const notes = orderNotes(order)
  return notes.requests > 0 || notes.unpriced > 0
}

/** Invoiced while something on it had no price, delivered or not: it waits for that price until the office sets it. */
export function needsPrice(order: OfficeOrder): boolean {
  return (order.status === 'confirmed' || order.status === 'delivered') && totalIsPartial(order)
}

/**
 * The office's four views. Every new order is in exactly one of Ready and Needs a look:
 * Ready can be confirmed as it is, all at once; Needs a look has something unpriced,
 * was asked to be canceled, or is late and may need a call first,
 * and is confirmed one at a time. An invoiced order still without a price is there too.
 * Confirmed holds every invoiced order, the delivered ones included.
 */
export const inboxFilters = ['ready', 'needsLook', 'confirmed', 'all'] as const
export type InboxFilter = (typeof inboxFilters)[number]

/** New, with nothing unpriced, not late, and not asked to be canceled: safe to confirm with the others. */
export function isReady(order: OfficeOrder, today: IsoDate | undefined): boolean {
  return order.status === 'sent' && !needsALook(order) && !isLate(order, today) && !cancelAsked(order) && hasSomethingToInvoice(order)
}

export function filterOrders(orders: readonly OfficeOrder[], filter: InboxFilter, today: IsoDate | undefined): OfficeOrder[] {
  if (filter === 'ready') return orders.filter((order) => isReady(order, today))
  if (filter === 'needsLook') return orders.filter((order) => (order.status === 'sent' && !isReady(order, today)) || needsPrice(order))
  if (filter === 'confirmed') return orders.filter((order) => order.status === 'confirmed' || order.status === 'delivered')
  return [...orders]
}

export type SortKey = 'work' | 'location' | 'placed' | 'delivery' | 'delivered' | 'products' | 'total' | 'status'
export interface Sort {
  key: SortKey
  direction: 'asc' | 'desc'
}

const statusRank: Record<OfficeOrder['status'], number> = { sent: 0, confirmed: 1, delivered: 2, canceled: 3 }

/** Still waiting to be confirmed after its delivery day has passed: the most urgent kind of order. */
export function isLate(order: OfficeOrder, today: IsoDate | undefined): boolean {
  return today !== undefined && order.status === 'sent' && order.deliveryDate < today
}

/**
 * Late orders first, the most overdue at the top; then upcoming deliveries, soonest
 * first; then past ones, most recent first. Within a day, new before confirmed, then
 * the oldest sent.
 */
function byWork(today: IsoDate | undefined) {
  // 0 late, 1 upcoming, 2 past and settled.
  const group = (order: OfficeOrder) => (isLate(order, today) ? 0 : today !== undefined && order.deliveryDate < today ? 2 : 1)
  return (a: OfficeOrder, b: OfficeOrder): number => {
    const aGroup = group(a)
    const bGroup = group(b)
    if (aGroup !== bGroup) return aGroup - bGroup
    const byDay = aGroup === 2 ? b.deliveryDate.localeCompare(a.deliveryDate) : a.deliveryDate.localeCompare(b.deliveryDate)
    return byDay || statusRank[a.status] - statusRank[b.status] || a.sentAt.localeCompare(b.sentAt)
  }
}

/** Sorts by a column; ties keep the order of work. Without today, every delivery counts as upcoming. */
export function sortOrders(
  orders: readonly OfficeOrder[],
  sort: Sort,
  locale: AppLocale,
  today?: IsoDate,
): OfficeOrder[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
  const compare: Record<SortKey, (a: OfficeOrder, b: OfficeOrder) => number> = {
    work: () => 0,
    location: (a, b) => collator.compare(a.location.name, b.location.name) || collator.compare(a.location.clientName, b.location.clientName),
    placed: (a, b) => a.sentAt.localeCompare(b.sentAt),
    delivery: (a, b) => a.deliveryDate.localeCompare(b.deliveryDate),
    delivered: (a, b) => (a.deliveredAt ?? '').localeCompare(b.deliveredAt ?? ''),
    products: (a, b) => summarizeSentOrder(a).productCount - summarizeSentOrder(b).productCount,
    total: (a, b) => summarizeSentOrder(a).total - summarizeSentOrder(b).total,
    status: (a, b) => statusRank[a.status] - statusRank[b.status],
  }
  const sign = sort.direction === 'asc' ? 1 : -1
  const work = byWork(today)
  return [...orders].sort((a, b) => {
    // Orders not yet delivered go last whichever way the Delivered column is sorted.
    if (sort.key === 'delivered' && !a.deliveredAt !== !b.deliveredAt) return a.deliveredAt ? -1 : 1
    return sign * compare[sort.key](a, b) || work(a, b)
  })
}

/**
 * The order to open after confirming one: the next unconfirmed order further down
 * the list as shown, or else the first unconfirmed one above it.
 */
export function nextToConfirm(view: readonly OfficeOrder[], afterReference: string): OfficeOrder | undefined {
  const index = view.findIndex((order) => order.reference === afterReference)
  const waiting = (order: OfficeOrder) => order.status === 'sent' && order.reference !== afterReference
  return view.slice(index + 1).find(waiting) ?? view.slice(0, Math.max(index, 0)).find(waiting)
}

/** What "Confirm all" takes: the total of its orders, and how many clients they are for. Only ready orders, so nothing is left out for lack of a price. */
export function batchTotals(orders: readonly OfficeOrder[]): { total: Cents; clients: number } {
  return {
    total: sumCents(orders.map((order) => summarizeSentOrder(order).total)),
    clients: new Set(orders.map((order) => order.location.clientName)).size,
  }
}

/**
 * The orders still to be delivered and how many of them the office has confirmed. A late
 * order counts, and still does on the day it is confirmed, so confirming it moves the count on.
 */
export function progress(orders: readonly OfficeOrder[], today: IsoDate, timeZone: string): { confirmed: number; total: number } {
  const confirmedToday = (order: OfficeOrder) => order.status === 'confirmed' && order.confirmedAt !== undefined && dayIn(order.confirmedAt, timeZone) === today
  const ahead = orders.filter(
    (order) => order.status !== 'delivered' && order.status !== 'canceled' && (order.deliveryDate >= today || isLate(order, today) || confirmedToday(order)),
  )
  return { confirmed: ahead.filter((order) => order.status === 'confirmed').length, total: ahead.length }
}

/** What an order is, in the order it is read: where it stands, what is wrong, what to price, what to read, whether it was changed. */
export type OrderFlag = OrderStatus | 'cancelAsked' | 'late' | 'unpriced' | 'request' | 'note' | 'changed'

export function orderFlags(order: OfficeOrder, today: IsoDate | undefined): OrderFlag[] {
  const notes = orderNotes(order)
  const flags: [OrderFlag, boolean][] = [
    // A delivered order is invoiced too, and says both.
    ['sent', order.status === 'sent'],
    ['confirmed', order.status === 'confirmed' || order.status === 'delivered'],
    ['delivered', order.status === 'delivered'],
    ['canceled', order.status === 'canceled'],
    ['cancelAsked', cancelAsked(order)],
    ['late', isLate(order, today)],
    ['unpriced', notes.unpriced > 0 && order.status !== 'canceled'],
    ['request', notes.requests > 0 && order.status !== 'canceled'],
    ['note', hasChefNote(order)],
    ['changed', wasChanged(order)],
  ]
  return flags.filter(([, applies]) => applies).map(([flag]) => flag)
}

/**
 * The client's change is news until the office confirms the order; the office's own, of the
 * lines or the day, matters until it is delivered. The open order says who changed what.
 */
function wasChanged(order: OfficeOrder): boolean {
  if (order.status === 'sent' && order.chefChange !== undefined) return true
  return (order.status === 'sent' || order.status === 'confirmed') && (orderHasChanges(order) || order.moved !== undefined)
}

/** The flags without New, for the lists: a row's Invoice or Review already says it. */
export function otherFlags(order: OfficeOrder, today: IsoDate | undefined): OrderFlag[] {
  return orderFlags(order, today).filter((flag) => flag !== 'sent')
}
