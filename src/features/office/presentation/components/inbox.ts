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

/**
 * Waiting to be invoiced: a new order, or one sent back to be invoiced when its invoice was voided or
 * is to be revised (a delivered one stays delivered), until Invoice is pressed again.
 */
export function awaitingInvoice(order: Pick<OfficeOrder, 'status' | 'correcting' | 'confirmedAt'>): boolean {
  return order.status === 'sent' || (order.status === 'delivered' && order.correcting !== undefined && order.confirmedAt === undefined)
}

/** A new order the office should open before confirming, rather than confirm from the list. */
export function needsALook(order: OfficeOrder): boolean {
  if (!awaitingInvoice(order)) return false
  const notes = orderNotes(order)
  return notes.requests > 0 || notes.unpriced > 0
}

/** Invoiced while something on it had no price, delivered or not: it waits for that price until the office sets it. */
export function needsPrice(order: OfficeOrder): boolean {
  return (order.status === 'confirmed' || order.status === 'delivered') && !awaitingInvoice(order) && totalIsPartial(order)
}

/**
 * The office's four views. Every new order is in exactly one of Ready and Needs a look:
 * Ready can be confirmed as it is, all at once; Needs a look has something unpriced,
 * was asked to be canceled, or is late and may need a call first,
 * and is confirmed one at a time. An invoiced order still without a price is there too.
 * Confirmed holds every invoiced order, the delivered ones included. Unpaid holds those whose invoice
 * still owes something, in part or in whole.
 */
export const inboxFilters = ['ready', 'needsLook', 'confirmed', 'unpaid', 'all'] as const
export type InboxFilter = (typeof inboxFilters)[number]

/** A view's name on the row and in the Views menu. */
export function builtInLabel(choice: InboxFilter, t: (key: string) => string): string {
  if (choice === 'ready') return t('office.filters.ready')
  if (choice === 'needsLook') return t('office.filters.needsLook')
  if (choice === 'confirmed') return t('office.filters.confirmed')
  if (choice === 'unpaid') return t('office.filters.unpaid')
  return t('office.filters.all')
}

/** The view named in the page's address (`?view=`), so going back or reloading returns to it. Undefined when none is named. */
export function filterIn(query: Record<string, unknown>): InboxFilter | undefined {
  return inboxFilters.find((choice) => choice === query.view)
}

/** New, with nothing unpriced, not late, and not asked to be canceled: safe to confirm with the others. */
export function isReady(order: OfficeOrder, today: IsoDate | undefined): boolean {
  return awaitingInvoice(order) && !needsALook(order) && !isLate(order, today) && !cancelAsked(order) && hasSomethingToInvoice(order)
}

export function filterOrders(orders: readonly OfficeOrder[], filter: InboxFilter, today: IsoDate | undefined): OfficeOrder[] {
  if (filter === 'ready') return orders.filter((order) => isReady(order, today))
  if (filter === 'needsLook') return orders.filter((order) => (awaitingInvoice(order) && !isReady(order, today)) || needsPrice(order))
  if (filter === 'confirmed') return orders.filter((order) => (order.status === 'confirmed' || order.status === 'delivered') && !awaitingInvoice(order))
  if (filter === 'unpaid') return orders.filter((order) => order.payment !== undefined && order.payment.owedCents > 0)
  return [...orders]
}

export type SortKey = 'work' | 'location' | 'reference' | 'invoice' | 'delivery' | 'status' | 'total'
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
    reference: (a, b) => collator.compare(a.reference, b.reference),
    invoice: (a, b) => collator.compare(a.invoiceNumber ?? '', b.invoiceNumber ?? ''),
    delivery: (a, b) => a.deliveryDate.localeCompare(b.deliveryDate),
    total: (a, b) => summarizeSentOrder(a).total - summarizeSentOrder(b).total,
    status: (a, b) => statusRank[a.status] - statusRank[b.status],
  }
  const sign = sort.direction === 'asc' ? 1 : -1
  const work = byWork(today)
  const missingLast = (a: OfficeOrder, b: OfficeOrder) => (sort.key === 'invoice' ? (a.invoiceNumber === undefined ? 1 : 0) - (b.invoiceNumber === undefined ? 1 : 0) : 0)
  return [...orders].sort((a, b) => missingLast(a, b) || sign * compare[sort.key](a, b) || work(a, b))
}

/** What "Confirm all" takes: the total of its orders, and how many clients they are for. Only ready orders, so nothing is left out for lack of a price. */
export function batchTotals(orders: readonly OfficeOrder[]): { total: Cents; clients: number } {
  return {
    total: sumCents(orders.map((order) => summarizeSentOrder(order).total)),
    clients: new Set(orders.map((order) => order.location.clientName)).size,
  }
}

/** What an order is, in the order it is read: where it stands, what is wrong, what to price, what to read, whether it was changed. */
export type OrderFlag = OrderStatus | 'cancelAsked' | 'late' | 'needsLook' | 'unpriced' | 'request' | 'note' | 'changed' | 'invoiceVoided' | 'credited' | 'overdue'

export function orderFlags(order: OfficeOrder, today: IsoDate | undefined): OrderFlag[] {
  const notes = orderNotes(order)
  const flags: [OrderFlag, boolean][] = [
    // A delivered order is invoiced too, and says both.
    ['sent', awaitingInvoice(order)],
    ['confirmed', order.status === 'confirmed' || (order.status === 'delivered' && !awaitingInvoice(order))],
    ['delivered', order.status === 'delivered'],
    ['canceled', order.status === 'canceled'],
    ['cancelAsked', cancelAsked(order)],
    ['late', isLate(order, today)],
    // Signed with a reason the business said needs a look, until the office marks it handled.
    ['needsLook', order.look !== undefined && order.look.handledAt === undefined],
    ['unpriced', notes.unpriced > 0 && order.status !== 'canceled'],
    ['request', notes.requests > 0 && order.status !== 'canceled'],
    ['note', hasChefNote(order)],
    ['changed', wasChanged(order)],
    // Its invoice was voided at some point: said for good, however many times.
    ['invoiceVoided', order.invoiceVoided === true],
    // A credit memo in force on its invoice: said for good, as history, never as a problem.
    ['credited', (order.payment?.creditedCents ?? 0) > 0],
    // Past its due day and still owing; gone once paid.
    ['overdue', order.payment !== undefined && order.payment.owedCents > 0 && order.payment.daysOverdue > 0],
  ]
  return flags.filter(([, applies]) => applies).map(([flag]) => flag)
}

/**
 * Delivered and owing nothing: its voided invoice and its credit are history by now, said in grey
 * rather than as something to act on (owner, 2026-12-07). What still needs doing keeps its color.
 */
export function isSettled(order: OfficeOrder): boolean {
  return order.status === 'delivered' && order.payment !== undefined && order.payment.owedCents === 0
}

/** In a list that shows the invoice number, the number says it is invoiced and its payment whether it is overdue: neither is said again. */
export function listFlags(order: OfficeOrder, today: IsoDate | undefined, showsInvoice: boolean): OrderFlag[] {
  const flags = orderFlags(order, today)
  // Under the number, its payment says Overdue already.
  return showsInvoice && order.invoiceNumber !== undefined ? flags.filter((flag) => flag !== 'confirmed' && flag !== 'overdue') : flags
}

/**
 * The client's change is news until the office confirms the order; the office's own, of the
 * lines or the day, matters until it is delivered. The open order says who changed what.
 */
function wasChanged(order: OfficeOrder): boolean {
  if (order.status === 'sent' && order.chefChange !== undefined) return true
  return (order.status === 'sent' || order.status === 'confirmed') && (orderHasChanges(order) || order.moved !== undefined)
}

