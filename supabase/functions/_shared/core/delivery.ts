/**
 * When an order may be delivered: the days it may ask for, and the times the
 * office lets a chef ask for. Pure, no I/O, shared by browser and server: the
 * server applies the same rules to what a screen sends.
 */

import { daysBetween, type IsoDate, type Weekday } from './ordering.ts'

/** A time of day written HH:MM on a 24-hour clock, in the business's own time zone. */
export type ClockTime = string

export const deliveryPeriods = ['morning', 'afternoon', 'evening'] as const
export type DeliveryPeriod = (typeof deliveryPeriods)[number]

export interface TimeRange {
  from: ClockTime
  to: ClockTime
}

/** A range the office may offer. Its hours are kept while it is off. */
export interface OfferedRange extends TimeRange {
  offered: boolean
}

/** The office's setting: which times a chef may ask for. A time is always optional for the chef. */
export interface DeliveryTimeSetting {
  periods: Record<DeliveryPeriod, OfferedRange>
  /** A time to the half hour, between these hours. */
  exact: OfferedRange
}

/** What a chef asks for. */
export type DeliveryTimeChoice = { kind: 'period'; period: DeliveryPeriod } | { kind: 'exact'; at: ClockTime }

/** What an order keeps: a time of day with the hours it had when it was asked for. */
export type DeliveryTime = ({ kind: 'period'; period: DeliveryPeriod } & TimeRange) | { kind: 'exact'; at: ClockTime }

const EXACT_STEP_MINUTES = 30
const DAYS_AHEAD = 60
const DAY_MS = 86_400_000

/** A business starts with every time off: chefs choose only the day. */
export const noDeliveryTimes: DeliveryTimeSetting = {
  periods: {
    morning: { offered: false, from: '06:00', to: '12:00' },
    afternoon: { offered: false, from: '12:00', to: '17:00' },
    evening: { offered: false, from: '17:00', to: '20:00' },
  },
  exact: { offered: false, from: '06:00', to: '18:00' },
}

function minutesOf(time: ClockTime): number {
  const [hours, minutes] = time.split(':').map(Number) as [number, number]
  return hours * 60 + minutes
}

function clockTime(minutes: number): ClockTime {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Every time from one to another, in steps of half an hour, both ends included where a step lands on them. */
export function halfHours({ from, to }: TimeRange): ClockTime[] {
  const times: ClockTime[] = []
  for (let at = minutesOf(from); at <= minutesOf(to); at += EXACT_STEP_MINUTES) times.push(clockTime(at))
  return times
}

/** The times of day a chef may ask for. An order being changed may keep its own (`kept`), with the hours it was offered. */
export function offeredPeriods(setting: DeliveryTimeSetting, kept?: DeliveryTime): (TimeRange & { period: DeliveryPeriod })[] {
  return deliveryPeriods.flatMap((period) => {
    if (kept?.kind === 'period' && kept.period === period) return [{ period, from: kept.from, to: kept.to }]
    const { offered, from, to } = setting.periods[period]
    return offered ? [{ period, from, to }] : []
  })
}

export function offeredExactTimes(setting: DeliveryTimeSetting, kept?: DeliveryTime): ClockTime[] {
  const times = setting.exact.offered ? halfHours(setting.exact) : []
  return kept?.kind === 'exact' && !times.includes(kept.at) ? [...times, kept.at].sort() : times
}

/** What a chef would have chosen to get this time. */
export function choiceOf(time: DeliveryTime | undefined): DeliveryTimeChoice | null {
  if (!time) return null
  return time.kind === 'exact' ? { kind: 'exact', at: time.at } : { kind: 'period', period: time.period }
}

export function sameChoice(a: DeliveryTimeChoice | null, b: DeliveryTimeChoice | null): boolean {
  if (!a || !b) return a === b
  if (a.kind === 'exact') return b.kind === 'exact' && a.at === b.at
  return b.kind === 'period' && a.period === b.period
}

/**
 * The time to keep on the order, or undefined when the office does not offer it (any
 * more). An order being changed may keep the time it already has (`kept`).
 */
export function deliveryTimeFor(choice: DeliveryTimeChoice, setting: DeliveryTimeSetting, kept?: DeliveryTime): DeliveryTime | undefined {
  if (kept && sameChoice(choice, choiceOf(kept))) return kept
  if (choice.kind === 'exact') {
    return offeredExactTimes(setting).includes(choice.at) ? { kind: 'exact', at: choice.at } : undefined
  }
  const { offered, from, to } = setting.periods[choice.period]
  return offered ? { kind: 'period', period: choice.period, from, to } : undefined
}

/** The ranges that are on but do not end after they start. The setting cannot be saved while there are any. */
export function rangesToFix(setting: DeliveryTimeSetting): (DeliveryPeriod | 'exact')[] {
  const broken = ({ offered, from, to }: OfferedRange) => offered && minutesOf(from) >= minutesOf(to)
  return [
    ...deliveryPeriods.filter((period) => broken(setting.periods[period])),
    ...(broken(setting.exact) ? (['exact'] as const) : []),
  ]
}

/** The furthest day an order placed today may ask for. */
export function latestDeliveryDay(today: IsoDate): IsoDate {
  return new Date(Date.parse(`${today}T00:00:00Z`) + DAYS_AHEAD * DAY_MS).toISOString().slice(0, 10)
}

/** Whether an order placed today may ask for a day: after today, not too far ahead, on a day the business delivers. */
export function mayDeliverOn(day: IsoDate, today: IsoDate, deliveryWeekdays: readonly Weekday[]): boolean {
  const ahead = daysBetween(today, day)
  return ahead > 0 && ahead <= DAYS_AHEAD && deliveryWeekdays.includes(new Date(`${day}T00:00:00Z`).getUTCDay() as Weekday)
}
