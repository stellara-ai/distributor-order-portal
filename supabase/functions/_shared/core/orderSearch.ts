/**
 * Finding orders: what the office's and the customer's lists filter, sort and page by, as it lives
 * in the page's address (so Back, reloading and a shared link keep it), and the delivery-date
 * ranges a person picks by name ("This week"). The server's `search_orders` does the finding.
 * Pure, no I/O.
 */

import * as z from 'zod'

import type { IsoDate } from './ordering.ts'

export const searchStatuses = ['sent', 'confirmed', 'delivered', 'canceled'] as const
export type SearchStatus = (typeof searchStatuses)[number]
export const searchSorts = ['delivery', 'sent', 'reference', 'client'] as const
export type SearchSort = (typeof searchSorts)[number]
/** Which day a search's days are: the delivery day, the day the order was placed, or the day it was invoiced. */
export const dateKinds = ['delivery', 'ordered', 'invoiced'] as const
export type DateKind = (typeof dateKinds)[number]
export const dayRanges = ['today', 'tomorrow', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'custom'] as const
export type DayRange = (typeof dayRanges)[number]

/**
 * What an order may be asked to have, in More filters: a line without a price, a request, a note, a
 * change by the office, something still to look at after it was signed.
 */
export const searchHas = ['noPrice', 'request', 'note', 'changed', 'needsLook'] as const
export type SearchHas = (typeof searchHas)[number]

/**
 * More filters, Payment: the order's issued invoice by what it still owes (payments-spec.md, section
 * 10). Any one asked matches; Overdue is owed and past its due date.
 */
export const searchPayments = ['unpaid', 'partly_paid', 'paid', 'overdue'] as const
export type SearchPayment = (typeof searchPayments)[number]

/** One page holds this many orders; the next loads as the list is scrolled. */
export const PAGE_SIZE = 50

export interface OrderSearch {
  words?: string
  /** One order, by its exact number: picked from the suggestions, never typed into the words. */
  orderNumber?: string
  /** The order of one invoice, by its exact number, a voided one's too. */
  invoiceNumber?: string
  /** A named range, or `custom` with its own from and to. */
  range?: DayRange
  /** Which day the range is of; the delivery day unless said. */
  dateOf?: Exclude<DateKind, 'delivery'>
  from?: IsoDate
  to?: IsoDate
  statuses: SearchStatus[]
  clientId?: string
  locationId?: string
  routeId?: string
  /** More filters: invoice numbers from and to, by their last digits. */
  invoiceFrom?: number
  invoiceTo?: number
  /** More filters: the total at least and at most, in cents. */
  totalMin?: number
  totalMax?: number
  /** More filters: a product on the order, by its name in either language. */
  product?: string
  /** More filters: who sent it, by name. */
  sentBy?: string
  /** More filters: what it must have, every one of them. */
  has?: SearchHas[]
  /** More filters: what its invoice still owes, any one of them. */
  payment?: SearchPayment[]
  sort: SearchSort
  descending: boolean
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
/** An invoice number: digits, with a client's prefix ("HOS-1070") or an imported number's suffix ("303072-B"). */
const numberShape = /^(?=[^\s]{1,24}$)(?=.*\d)[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/
const id = z.uuid()
const one = (value: unknown) => (Array.isArray(value) ? value[0] : value)

/** The search a page's address holds; anything it does not understand is left out. */
export function searchFrom(query: Record<string, unknown>): OrderSearch {
  const text = (key: string) => {
    const value = one(query[key])
    return typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, 80) : undefined
  }
  const range = dayRanges.find((name) => name === text('range'))
  const from = day.safeParse(text('from'))
  const to = day.safeParse(text('to'))
  const statuses = (text('status') ?? '').split(',').filter((value): value is SearchStatus => (searchStatuses as readonly string[]).includes(value))
  const pick = (key: string) => {
    const parsed = id.safeParse(text(key))
    return parsed.success ? parsed.data : undefined
  }
  const sort = searchSorts.find((name) => name === text('sort')) ?? 'delivery'
  const words = text('q')
  const orderNumber = text('no')
  const invoiceNumber = text('inv')
  const dateOf = (['ordered', 'invoiced'] as const).find((kind) => kind === text('on'))
  const whole = (key: string) => {
    const value = text(key)
    return value && /^\d{1,15}$/.test(value) ? Number(value) : undefined
  }
  const cents = (key: string) => {
    const value = text(key)
    return value && /^\d{1,9}(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : undefined
  }
  const invoiceFrom = whole('ifrom')
  const invoiceTo = whole('ito')
  const totalMin = cents('min')
  const totalMax = cents('max')
  const product = text('product')
  const sentBy = text('by')
  const has = searchHas.filter((item) => (text('has') ?? '').split(',').includes(item))
  const payment = searchPayments.filter((item) => (text('pay') ?? '').split(',').includes(item))
  const clientId = pick('client')
  const locationId = pick('location')
  const routeId = pick('route')
  return {
    ...(words ? { words } : {}),
    ...(orderNumber && /^\d{1,15}$/.test(orderNumber) ? { orderNumber } : {}),
    ...(invoiceNumber && numberShape.test(invoiceNumber) ? { invoiceNumber: invoiceNumber.toUpperCase() } : {}),
    ...(range ? { range } : {}),
    ...(range && dateOf ? { dateOf } : {}),
    ...(range === 'custom' && from.success ? { from: from.data } : {}),
    ...(range === 'custom' && to.success ? { to: to.data } : {}),
    statuses: [...new Set(statuses)],
    ...(clientId ? { clientId } : {}),
    ...(locationId ? { locationId } : {}),
    ...(routeId ? { routeId } : {}),
    ...(invoiceFrom !== undefined ? { invoiceFrom } : {}),
    ...(invoiceTo !== undefined ? { invoiceTo } : {}),
    ...(totalMin !== undefined ? { totalMin } : {}),
    ...(totalMax !== undefined ? { totalMax } : {}),
    ...(product ? { product } : {}),
    ...(sentBy ? { sentBy } : {}),
    ...(has.length > 0 ? { has } : {}),
    ...(payment.length > 0 ? { payment } : {}),
    sort,
    descending: text('dir') !== 'asc',
  }
}

/** The address for a search: only what differs from no filter at all, so a plain list keeps a plain link. */
export function queryOf(search: OrderSearch): Record<string, string> {
  return {
    ...(search.words ? { q: search.words } : {}),
    ...(search.orderNumber ? { no: search.orderNumber } : {}),
    ...(search.invoiceNumber ? { inv: search.invoiceNumber } : {}),
    ...(search.range ? { range: search.range } : {}),
    ...(search.range && search.dateOf ? { on: search.dateOf } : {}),
    ...(search.range === 'custom' && search.from ? { from: search.from } : {}),
    ...(search.range === 'custom' && search.to ? { to: search.to } : {}),
    ...(search.statuses.length > 0 ? { status: search.statuses.join(',') } : {}),
    ...(search.clientId ? { client: search.clientId } : {}),
    ...(search.locationId ? { location: search.locationId } : {}),
    ...(search.routeId ? { route: search.routeId } : {}),
    ...(search.invoiceFrom !== undefined ? { ifrom: String(search.invoiceFrom) } : {}),
    ...(search.invoiceTo !== undefined ? { ito: String(search.invoiceTo) } : {}),
    ...(search.totalMin !== undefined ? { min: String(search.totalMin / 100) } : {}),
    ...(search.totalMax !== undefined ? { max: String(search.totalMax / 100) } : {}),
    ...(search.product ? { product: search.product } : {}),
    ...(search.sentBy ? { by: search.sentBy } : {}),
    ...(search.has && search.has.length > 0 ? { has: search.has.join(',') } : {}),
    ...(search.payment && search.payment.length > 0 ? { pay: search.payment.join(',') } : {}),
    ...(search.sort !== 'delivery' ? { sort: search.sort } : {}),
    ...(!search.descending ? { dir: 'asc' } : {}),
  }
}

const shift = (date: IsoDate, days: number): IsoDate => {
  const moved = new Date(`${date}T12:00:00Z`)
  moved.setUTCDate(moved.getUTCDate() + days)
  return moved.toISOString().slice(0, 10)
}

/** The delivery days a search covers: a named range from today (weeks start on Monday), or its own days. */
export function daysOf(search: Pick<OrderSearch, 'range' | 'from' | 'to'>, today: IsoDate): { from?: IsoDate; to?: IsoDate } {
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = shift(today, -weekday)
  const month = today.slice(0, 8)
  const lastOfMonth = (first: IsoDate) => {
    const next = new Date(`${first}T12:00:00Z`)
    next.setUTCMonth(next.getUTCMonth() + 1, 0)
    return next.toISOString().slice(0, 10)
  }
  switch (search.range) {
    case 'today':
      return { from: today, to: today }
    case 'tomorrow':
      return { from: shift(today, 1), to: shift(today, 1) }
    case 'thisWeek':
      return { from: monday, to: shift(monday, 6) }
    case 'lastWeek':
      return { from: shift(monday, -7), to: shift(monday, -1) }
    case 'thisMonth':
      return { from: `${month}01`, to: lastOfMonth(`${month}01`) }
    case 'lastMonth': {
      const first = new Date(`${month}01T12:00:00Z`)
      first.setUTCMonth(first.getUTCMonth() - 1)
      const start = first.toISOString().slice(0, 10)
      return { from: start, to: lastOfMonth(start) }
    }
    case 'custom':
      return { ...(search.from ? { from: search.from } : {}), ...(search.to ? { to: search.to } : {}) }
    default:
      return {}
  }
}

/** How many of More filters are on: each range, text and thing to have counts once. */
export const moreFiltersOn = (search: OrderSearch): number =>
  (search.invoiceFrom !== undefined || search.invoiceTo !== undefined ? 1 : 0) +
  (search.totalMin !== undefined || search.totalMax !== undefined ? 1 : 0) +
  (search.product ? 1 : 0) +
  (search.sentBy ? 1 : 0) +
  (search.has?.length ?? 0) +
  (search.payment?.length ?? 0)

/** How many filters are on, for the phone's "Filters · 2". Sort and words are not filters. */
export const filtersOn = (search: OrderSearch): number =>
  (search.range ? 1 : 0) + (search.statuses.length > 0 ? 1 : 0) + (search.clientId ? 1 : 0) + (search.locationId ? 1 : 0) + (search.routeId ? 1 : 0) + moreFiltersOn(search)

/** What typing in the search box offers, each to be picked, so a search says what it looks for. */
export type Suggestion =
  | { kind: 'order'; number: string }
  | { kind: 'invoice'; number: string }
  | { kind: 'client'; id: string; name: string }
  | { kind: 'location'; id: string; name: string; clientName?: string }
  | { kind: 'words'; words: string }

/** At most this many clients, and as many locations, are offered: more words narrow them. */
export const SUGGESTED_NAMES = 4

/**
 * What the typed text may mean, most exact first: an order number (digits only), an invoice number
 * (digits, or a client prefix and digits), the clients and the locations whose names hold it
 * (accents and case aside, names that start with it first), and last, everything that holds it, as
 * the words search always did. Nothing for nothing typed.
 */
export function suggestionsFor(
  typed: string,
  names: { clients: readonly { id: string; name: string }[]; locations: readonly { id: string; name: string; clientName?: string }[] },
): Suggestion[] {
  const text = typed.trim().slice(0, 80)
  if (!text) return []
  const fold = (value: string) => value.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  const wanted = fold(text)
  const byName = <T extends { name: string }>(items: readonly T[]) =>
    items
      .filter((item) => fold(item.name).includes(wanted))
      .sort((a, b) => Number(!fold(a.name).startsWith(wanted)) - Number(!fold(b.name).startsWith(wanted)) || a.name.localeCompare(b.name))
      .slice(0, SUGGESTED_NAMES)
  const numbers: Suggestion[] = [
    ...(/^\d{1,15}$/.test(text) ? [{ kind: 'order' as const, number: text }] : []),
    ...(numberShape.test(text) ? [{ kind: 'invoice' as const, number: text.toUpperCase() }] : []),
  ]
  return [
    ...numbers,
    ...byName(names.clients).map(({ id, name }) => ({ kind: 'client' as const, id, name })),
    ...byName(names.locations).map(({ id, name, clientName }) => ({ kind: 'location' as const, id, name, ...(clientName ? { clientName } : {}) })),
    { kind: 'words', words: text },
  ]
}

/**
 * The search with a suggestion picked. A number replaces any other number and the words (one order
 * is asked for); a client replaces the client and any location; a location replaces the location;
 * words replace the words. Days, statuses and the rest stay.
 */
export function withSuggestion(search: OrderSearch, picked: Suggestion): OrderSearch {
  const next: OrderSearch = { ...search, statuses: [...search.statuses] }
  if (picked.kind === 'order' || picked.kind === 'invoice') {
    delete next.orderNumber
    delete next.invoiceNumber
    delete next.words
    if (picked.kind === 'order') next.orderNumber = picked.number
    else next.invoiceNumber = picked.number
  } else if (picked.kind === 'client') {
    next.clientId = picked.id
    delete next.locationId
  } else if (picked.kind === 'location') {
    next.locationId = picked.id
  } else {
    next.words = picked.words
  }
  return next
}

/** Typed words as a pattern the database matches literally: its wildcards are escaped. */
export const literal = (words: string): string => words.replace(/[\\%_]/g, (character) => `\\${character}`)

/** An order as a customer's own search reads it. */
export interface Searchable {
  reference: string
  deliveryDate: IsoDate
  /** When it was placed and invoiced, as ISO timestamps: for a search by those days. */
  sentAt?: string
  confirmedAt?: string
  status: string
  lines: readonly { name: { en: string; es: string } }[]
  requests?: readonly { text: string }[]
}

/**
 * Whether one of a customer's orders matches their search, on their own device (a location's
 * orders are few): its number starts with the words, or a product or request on it holds them; its
 * delivery day is in the days; its status is one asked for.
 */
export function matchesSearch(order: Searchable, search: OrderSearch, today: IsoDate): boolean {
  const days = daysOf(search, today)
  const day = search.dateOf === 'ordered' ? order.sentAt?.slice(0, 10) : search.dateOf === 'invoiced' ? order.confirmedAt?.slice(0, 10) : order.deliveryDate
  // Days asked of a day the order does not have (not invoiced yet) leave it out.
  if ((days.from || days.to) && !day) return false
  if (days.from && day && day < days.from) return false
  if (days.to && day && day > days.to) return false
  if (search.statuses.length > 0 && !(search.statuses as readonly string[]).includes(order.status)) return false
  const words = search.words?.toLocaleLowerCase()
  if (!words) return true
  if (order.reference.toLocaleLowerCase().startsWith(words)) return true
  const fold = (text: string) => text.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  const wanted = fold(words)
  return order.lines.some((line) => fold(line.name.en).includes(wanted) || fold(line.name.es).includes(wanted)) || (order.requests ?? []).some((request) => fold(request.text).includes(wanted))
}

/**
 * Which days a search may ask for, by which date: an order cannot be placed or invoiced in days yet
 * to come, so "Tomorrow" fits only the delivery day.
 */
export function rangesFor(dateOf: OrderSearch['dateOf']): readonly DayRange[] {
  return dateOf ? dayRanges.filter((range) => range !== 'tomorrow') : dayRanges
}

/**
 * Which statuses fit the date and days asked (owner, 2026-12-03: no choice may contradict another).
 * By invoice day, only orders invoiced: invoiced or delivered (one not invoiced has no invoice day,
 * and a canceled one's invoice was voided). Days wholly to come, by delivery day, cannot hold an
 * order delivered yet.
 */
export function statusesFor(search: Pick<OrderSearch, 'dateOf' | 'range' | 'from' | 'to'>, today: IsoDate): readonly SearchStatus[] {
  if (search.dateOf === 'invoiced') return ['confirmed', 'delivered']
  const { from } = daysOf(search, today)
  if (!search.dateOf && from !== undefined && from > today) return searchStatuses.filter((status) => status !== 'delivered')
  return searchStatuses
}

/** The search with every choice that no longer fits the others taken off: days the date cannot have, statuses the days cannot hold. */
export function coherent(search: OrderSearch, today: IsoDate): OrderSearch {
  const next: OrderSearch = { ...search, statuses: [...search.statuses] }
  if (next.range && !rangesFor(next.dateOf).includes(next.range)) {
    delete next.range
    delete next.from
    delete next.to
  }
  const fits = statusesFor(next, today)
  next.statuses = next.statuses.filter((status) => fits.includes(status))
  // From never after to: the two ends are put the right way round.
  if (next.invoiceFrom !== undefined && next.invoiceTo !== undefined && next.invoiceFrom > next.invoiceTo) [next.invoiceFrom, next.invoiceTo] = [next.invoiceTo, next.invoiceFrom]
  if (next.totalMin !== undefined && next.totalMax !== undefined && next.totalMin > next.totalMax) [next.totalMin, next.totalMax] = [next.totalMax, next.totalMin]
  return next
}
