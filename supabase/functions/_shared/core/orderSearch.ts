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
export const dayRanges = ['today', 'tomorrow', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'custom'] as const
export type DayRange = (typeof dayRanges)[number]

/** One page holds this many orders; the next loads as the list is scrolled. */
export const PAGE_SIZE = 50

export interface OrderSearch {
  words?: string
  /** A named range, or `custom` with its own from and to. */
  range?: DayRange
  from?: IsoDate
  to?: IsoDate
  statuses: SearchStatus[]
  clientId?: string
  locationId?: string
  routeId?: string
  sort: SearchSort
  descending: boolean
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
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
  const clientId = pick('client')
  const locationId = pick('location')
  const routeId = pick('route')
  return {
    ...(words ? { words } : {}),
    ...(range ? { range } : {}),
    ...(range === 'custom' && from.success ? { from: from.data } : {}),
    ...(range === 'custom' && to.success ? { to: to.data } : {}),
    statuses: [...new Set(statuses)],
    ...(clientId ? { clientId } : {}),
    ...(locationId ? { locationId } : {}),
    ...(routeId ? { routeId } : {}),
    sort,
    descending: text('dir') !== 'asc',
  }
}

/** The address for a search: only what differs from no filter at all, so a plain list keeps a plain link. */
export function queryOf(search: OrderSearch): Record<string, string> {
  return {
    ...(search.words ? { q: search.words } : {}),
    ...(search.range ? { range: search.range } : {}),
    ...(search.range === 'custom' && search.from ? { from: search.from } : {}),
    ...(search.range === 'custom' && search.to ? { to: search.to } : {}),
    ...(search.statuses.length > 0 ? { status: search.statuses.join(',') } : {}),
    ...(search.clientId ? { client: search.clientId } : {}),
    ...(search.locationId ? { location: search.locationId } : {}),
    ...(search.routeId ? { route: search.routeId } : {}),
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

/** How many filters are on, for the phone's "Filters · 2". Sort and words are not filters. */
export const filtersOn = (search: OrderSearch): number =>
  (search.range ? 1 : 0) + (search.statuses.length > 0 ? 1 : 0) + (search.clientId ? 1 : 0) + (search.locationId ? 1 : 0) + (search.routeId ? 1 : 0)

/** Typed words as a pattern the database matches literally: its wildcards are escaped. */
export const literal = (words: string): string => words.replace(/[\\%_]/g, (character) => `\\${character}`)
