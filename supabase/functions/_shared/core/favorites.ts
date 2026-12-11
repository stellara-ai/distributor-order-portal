/**
 * Favorites and reminders (owner, 2026-12-04). A favorite is an order a location keeps under a
 * name: its products and quantities, never its prices. A favorite may have days: on each, at its
 * time, it is ready to send, and stays so that day until the location orders or someone says
 * "Not today". Nothing sends on its own; a person reviews it and sends it as any order.
 *
 * A reminder is one person's: on their days, at their time, when their location has not ordered
 * that day, they are told. The days and time are offered from the location's own history
 * (`learnedPattern`), and the person may change or turn them off.
 *
 * Days are the days an order is placed, in the business's time zone; times are "HH:MM" there.
 * Pure, no I/O: the server and the screens compute the same answers.
 */

import type { Thousandths } from './money.ts'
import { daysBetween, type IsoDate, type Weekday } from './ordering.ts'

export const FAVORITES_PER_LOCATION = 20
export const FAVORITE_NAME_MAX = 40
/** As many products as an order may hold. */
export const FAVORITE_LINES_MAX = 300
/** Where a new schedule or reminder starts when nothing better is known. */
export const DEFAULT_TIME = '09:00'
export const weekdays: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0]

export interface FavoriteLine {
  productId: string
  quantity: Thousandths
}

export interface Favorite {
  id: string
  locationId: string
  name: string
  lines: FavoriteLine[]
  /** The days it is ready to send; none means it is only kept. */
  days: Weekday[]
  /** From what time on those days, "HH:MM". */
  at: string
}

export interface Reminder {
  locationId: string
  days: Weekday[]
  at: string
}

/** A favorite set aside for one day ("Not today"). */
export interface Skip {
  favoriteId: string
  day: IsoDate
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
export const isClockTime = (text: string): boolean => TIME.test(text)

/**
 * A favorite's time is before the business's ordering cutoff (owner, 2026-12-09): a later one could never
 * make that day's delivery. No cutoff, any time.
 */
export const beforeCutoff = (at: string, cutoff: string | null | undefined): boolean => !cutoff || at < cutoff.slice(0, 5)

/** The times a favorite may be set to: every half hour of the day, ending before the cutoff. */
export function favoriteTimes(cutoff: string | null | undefined): string[] {
  return Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`).filter((at) => beforeCutoff(at, cutoff))
}

/** The day, its weekday and the time ("HH:MM") in a time zone. */
export function clockAt(timeZone: string, now: Date): { day: IsoDate; weekday: Weekday; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? ''
  const day = `${part('year')}-${part('month')}-${part('day')}`
  return { day, weekday: new Date(`${day}T00:00:00Z`).getUTCDay() as Weekday, time: `${part('hour')}:${part('minute')}` }
}

/**
 * When a favorite last went out, where the business is (owner, 2026-12-12): the later of the last
 * order sent from it (by hand or on its own) and a day it was sent on its own, with that day's time
 * (a day sent on its own without one goes at its time); and how many days ago. Nothing after a week.
 */
export function lastWentOut(
  favorite: { at: string; lastOrderedAt?: string | undefined },
  sentDays: readonly IsoDate[],
  timeZone: string,
  now: Date,
): { day: IsoDate; time: string; daysAgo: number } | undefined {
  const ordered = favorite.lastOrderedAt ? clockAt(timeZone, new Date(favorite.lastOrderedAt)) : undefined
  const sent = [...sentDays].sort().at(-1)
  const went = ordered && (!sent || ordered.day >= sent) ? { day: ordered.day, time: ordered.time } : sent ? { day: sent, time: favorite.at } : undefined
  if (!went) return undefined
  const today = clockAt(timeZone, now).day
  const daysAgo = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${went.day}T00:00:00Z`)) / 86_400_000)
  return daysAgo >= 0 && daysAgo < 7 ? { ...went, daysAgo } : undefined
}

/** The day it is due, where the business is: one of its days, at or after its time. Else undefined. */
export function dueDay(schedule: { days: readonly Weekday[]; at: string }, timeZone: string, now: Date): IsoDate | undefined {
  const { day, weekday, time } = clockAt(timeZone, now)
  return schedule.days.includes(weekday) && time >= schedule.at ? day : undefined
}

/** Whether an order was sent on that day where the business is. */
export function orderedOn(sentAts: readonly string[], day: IsoDate, timeZone: string): boolean {
  return sentAts.some((sentAt) => clockAt(timeZone, new Date(sentAt)).day === day)
}

/** The favorites ready to send now: due today, not set aside today, and the location has not ordered today. */
export function readyFavorites<F extends Pick<Favorite, 'id' | 'days' | 'at'>>(favorites: readonly F[], skips: readonly Skip[], sentAts: readonly string[], timeZone: string, now: Date): F[] {
  const { day } = clockAt(timeZone, now)
  if (orderedOn(sentAts, day, timeZone)) return []
  return favorites.filter((favorite) => dueDay(favorite, timeZone, now) === day && !skips.some((skip) => skip.favoriteId === favorite.id && skip.day === day))
}

/** Whether a favorite's time is still to come today: one of its days, before its time, and not set aside today. */
export function laterToday(favorite: Pick<Favorite, 'id' | 'days' | 'at'>, skips: readonly Skip[], timeZone: string, now: Date): boolean {
  const { day, weekday, time } = clockAt(timeZone, now)
  return favorite.days.includes(weekday) && time < favorite.at && !skips.some((skip) => skip.favoriteId === favorite.id && skip.day === day)
}

/**
 * When a favorite on days next goes, where the business is: later today while its time is to come, else
 * its next day, passing over days set aside ("Not today"); `skipped` names the first day passed over.
 * Undefined without days.
 */
export function nextSend(favorite: Pick<Favorite, 'id' | 'days' | 'at'>, skips: readonly Skip[], timeZone: string, now: Date): { day: IsoDate; skipped?: IsoDate } | undefined {
  if (favorite.days.length === 0) return undefined
  const { day: today, time } = clockAt(timeZone, now)
  const start = Date.parse(`${today}T00:00:00Z`)
  let skipped: IsoDate | undefined
  for (let ahead = 0; ahead <= 14; ahead += 1) {
    const date = new Date(start + ahead * 86_400_000)
    const day = date.toISOString().slice(0, 10)
    if (!favorite.days.includes(date.getUTCDay() as Weekday) || (ahead === 0 && time >= favorite.at)) continue
    if (skips.some((skip) => skip.favoriteId === favorite.id && skip.day === day)) {
      skipped ??= day
      continue
    }
    return { day, ...(skipped ? { skipped } : {}) }
  }
  return undefined
}

/** How many of the last weeks a weekday must have an order in to count as usual. */
const WEEKS = 4
const USUAL_IN = 3

/**
 * The days a location usually orders, and a time to remind before it does, from its own history:
 * a weekday counts when it had an order in at least 3 of the last 4 weeks (today not counted). The
 * time is an hour before its usual (middle) time of sending on those days, on the half hour, between
 * 06:00 and 20:00. Undefined while no day counts.
 */
export function learnedPattern(sentAts: readonly string[], timeZone: string, now: Date): { days: Weekday[]; at: string } | undefined {
  const today = clockAt(timeZone, now).day
  const seen = new Map<Weekday, { weeks: Set<number>; minutes: number[] }>()
  for (const sentAt of sentAts) {
    const { day, weekday, time } = clockAt(timeZone, new Date(sentAt))
    const age = daysBetween(day, today)
    if (age <= 0 || age > WEEKS * 7) continue
    const entry = seen.get(weekday) ?? { weeks: new Set<number>(), minutes: [] }
    entry.weeks.add(Math.floor((age - 1) / 7))
    const [hours, minutes] = time.split(':').map(Number) as [number, number]
    entry.minutes.push(hours * 60 + minutes)
    seen.set(weekday, entry)
  }
  const days = weekdays.filter((weekday) => (seen.get(weekday)?.weeks.size ?? 0) >= USUAL_IN)
  if (days.length === 0) return undefined
  const minutes = days.flatMap((weekday) => seen.get(weekday)?.minutes ?? []).sort((a, b) => a - b)
  const middle = minutes[Math.floor((minutes.length - 1) / 2)] ?? 9 * 60
  const at = Math.min(20 * 60, Math.max(6 * 60, Math.floor((middle - 60) / 30) * 30))
  return { days: [...days].sort((a, b) => a - b), at: `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}` }
}

/** An order as the suggestion reads it: when it was sent, its delivery day, and its quantities by product. */
export interface SentOrder {
  sentAt: string
  deliveryDate: IsoDate
  quantities: Record<string, Thousandths>
}

/** An order kept again and again that no favorite holds yet. */
export interface RepeatedOrder {
  /** Its products, each at the quantity it was sent at most often. */
  lines: FavoriteLine[]
  /** How many of the recent orders it matched. */
  times: number
  /** The weekday it is delivered on, when every match shares one. */
  weekday?: Weekday
  /** Its products, sorted: the same order offered again has the same key, so "No thanks" holds. */
  key: string
}

const SUGGEST_WEEKS = 8
const SUGGEST_AFTER = 3
const SUGGEST_MIN_PRODUCTS = 2
/** How alike two orders' products must be to count as the same order: shared over all, at least this. */
const ALIKE = 0.8

const alike = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => {
  let shared = 0
  for (const item of a) if (b.has(item)) shared += 1
  const all = a.size + b.size - shared
  return all > 0 && shared / all >= ALIKE
}

/**
 * An order the location sends again and again, worth keeping as a favorite (owner, 2026-12-09): of its
 * orders sent in the last 8 weeks, the one most others are alike to (80% of their products shared),
 * once at least 3 are, its products in at least half of them, at the quantity sent most often (the
 * latest on a tie). None while a favorite already holds an order alike, or fewer than 2 products remain.
 */
export function repeatedOrder(orders: readonly SentOrder[], favorites: readonly Pick<Favorite, 'lines'>[], timeZone: string, now: Date): RepeatedOrder | undefined {
  const today = clockAt(timeZone, now).day
  const recent = orders
    .filter((order) => {
      const age = daysBetween(clockAt(timeZone, new Date(order.sentAt)).day, today)
      return age >= 0 && age <= SUGGEST_WEEKS * 7
    })
    .map((order) => ({ ...order, products: new Set(Object.keys(order.quantities).filter((id) => (order.quantities[id] ?? 0) > 0)) }))
    .filter((order) => order.products.size > 0)
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
  let best: (typeof recent)[number][] = []
  for (const order of recent) {
    const matches = recent.filter((other) => alike(order.products, other.products))
    if (matches.length > best.length) best = matches
  }
  if (best.length < SUGGEST_AFTER) return undefined
  const counts = new Map<string, number>()
  for (const order of best) for (const id of order.products) counts.set(id, (counts.get(id) ?? 0) + 1)
  const kept = [...counts].filter(([, count]) => count * 2 >= best.length).map(([id]) => id).sort()
  if (kept.length < SUGGEST_MIN_PRODUCTS) return undefined
  const keptSet = new Set(kept)
  if (favorites.some((favorite) => alike(keptSet, new Set(favorite.lines.map((line) => line.productId))))) return undefined
  const lines = kept.map((productId) => {
    const seen = new Map<number, number>()
    // Newest first, so the first quantity to reach the highest count is the latest on a tie.
    for (const order of best) {
      const quantity = order.quantities[productId]
      if (quantity && quantity > 0) seen.set(quantity, (seen.get(quantity) ?? 0) + 1)
    }
    const [quantity] = [...seen].reduce((top, entry) => (entry[1] > top[1] ? entry : top))
    return { productId, quantity }
  })
  const weekdaysSeen = new Set(best.map((order) => new Date(`${order.deliveryDate}T00:00:00Z`).getUTCDay() as Weekday))
  const [only] = weekdaysSeen
  return { lines, times: best.length, key: kept.join(','), ...(weekdaysSeen.size === 1 && only !== undefined ? { weekday: only } : {}) }
}

/** The days in the order a week is read (Monday first), for showing. */
export const inWeekOrder = (days: readonly Weekday[]): Weekday[] => weekdays.filter((weekday) => days.includes(weekday))

/** A reminder, or a favorite's notice that it is ready, is told within this long of its time. */
export const NOTICE_WINDOW_MINUTES = 120
const minutesOf = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number) as [number, number]
  return hours * 60 + minutes
}

/**
 * The day to tell of it: due today and still within two hours of its time. Set later in the day
 * than its time, it waits for its next day instead of going off at once.
 */
export function noticeDay(schedule: { days: readonly Weekday[]; at: string }, timeZone: string, now: Date): IsoDate | undefined {
  const day = dueDay(schedule, timeZone, now)
  if (!day) return undefined
  return minutesOf(clockAt(timeZone, now).time) - minutesOf(schedule.at) < NOTICE_WINDOW_MINUTES ? day : undefined
}
