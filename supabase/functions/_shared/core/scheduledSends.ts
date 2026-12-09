/**
 * A favorite that sends on its own (owner, 2026-12-09). Only where the business allows it (the
 * `autoSend` feature), only on the favorite's days, at its time, through the same send a person makes,
 * at the day's prices. Each day it is due has one record (a "send"), kept for the location to look up:
 *
 * - An hour before its time, everyone who orders for the location hears what will go and when, with
 *   a way to stop that one or the schedule (the heads-up).
 * - At its time it is sent, unless something looks wrong: the location already has an order for that
 *   delivery day, or a product in it is no longer sold. Then it holds and asks ("We noticed you already
 *   ordered … Send it too?"), and waits for an answer until the ordering cutoff for that delivery day;
 *   with no answer by then it is not sent and is marked obsolete.
 * - Hard stops never ask: no delivery day the business offers, or the cutoff already passed.
 *
 * Pure, no I/O. Days are the days an order is placed, in the business's time zone.
 */

import { pastCutoff } from './notifications.ts'
import { clockAt } from './favorites.ts'
import { deliveryDateChoices, type IsoDate, type Weekday } from './ordering.ts'

/** How long before its time everyone is told it will go. */
export const HEADS_UP_MINUTES = 60

export const sendStatuses = ['heads_up', 'held', 'sent', 'not_sent'] as const
export type SendStatus = (typeof sendStatuses)[number]

/**
 * Why a send was held or not sent:
 * - already_ordered, product_gone: held, then the answer's or the clock's;
 * - answered_no: someone said not to send it; stopped: someone stopped this one, or the schedule;
 * - no_answer: held until the cutoff with no answer (obsolete);
 * - not_today: set aside for the day ("Not today"); turned_off: the business or the customer turned sending on its own off;
 * - no_delivery_day: the business offers no delivery day; cutoff_passed: too late for that delivery day;
 * - cannot_order: the person who set it may no longer order there.
 */
export const sendReasons = [
  'already_ordered',
  'product_gone',
  'answered_no',
  'stopped',
  'no_answer',
  'not_today',
  'turned_off',
  'no_delivery_day',
  'cutoff_passed',
  'cannot_order',
] as const
export type SendReason = (typeof sendReasons)[number]

/** A send as kept: one per favorite and day. */
export interface ScheduledSend {
  id: string
  favoriteId: string | null
  favoriteName: string
  locationId: string
  /** The day it was to go. */
  day: IsoDate
  deliveryDate: IsoDate | null
  status: SendStatus
  reason: SendReason | null
  /** The order it made. */
  reference: string | null
  /** The order already there for that delivery day, when that is why it held. */
  existing: string | null
  /** Who set it to send on its own. */
  setBy: string
  /** Who answered or stopped it, and when. */
  answeredBy: string | null
  answeredAt: string | null
  createdAt: string
}

/** What the clock knows of a favorite set to send on its own, on one run. */
export interface SendSituation {
  days: readonly Weekday[]
  at: string
  timeZone: string
  /** The business's ordering cutoff, "HH:MM"; none means no cutoff. */
  cutoff: string | null
  deliveryWeekdays: readonly Weekday[]
  /** The business and the client still allow it (`autoSend` in force) and it is still set. */
  allowed: boolean
  /** Its send for today, if one is kept. */
  send?: Pick<ScheduledSend, 'status' | 'deliveryDate'>
  /** Someone said "Not today" for today. */
  skipped: boolean
}

/** What the location already has, and whether its products are sold, for the delivery day in question. */
export interface SendCheck {
  /** The order already there for the delivery day (not canceled). */
  existing?: string
  /** Products in it the business no longer lists for the location. */
  gone: number
}

export type SendStep =
  | { kind: 'none' }
  /** Tell everyone it goes at its time. */
  | { kind: 'heads_up'; day: IsoDate; deliveryDate: IsoDate }
  /** Check what the location has, then send or hold. */
  | { kind: 'due'; day: IsoDate; deliveryDate: IsoDate }
  /** Recorded as not sent, without asking anyone. */
  | { kind: 'not_sent'; day: IsoDate; deliveryDate: IsoDate | null; reason: SendReason }
  /** A held send with no answer by the cutoff. */
  | { kind: 'obsolete'; day: IsoDate }

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** The delivery day an order placed today asks for by default: the next one the business offers. */
export const deliveryDayFor = (today: IsoDate, deliveryWeekdays: readonly Weekday[]): IsoDate | undefined => deliveryDateChoices(today, deliveryWeekdays, 1)[0]

/**
 * What the clock does now for a favorite set to send on its own. Each step happens once a day: the
 * send kept for the day says how far it got.
 */
export function nextStep(situation: SendSituation, now: Date): SendStep {
  const { day, weekday, time } = clockAt(situation.timeZone, now)
  if (!situation.days.includes(weekday)) return { kind: 'none' }
  const send = situation.send
  // Finished for the day.
  if (send && (send.status === 'sent' || send.status === 'not_sent')) return { kind: 'none' }
  const deliveryDate = send?.deliveryDate ?? deliveryDayFor(day, situation.deliveryWeekdays) ?? null
  const late = deliveryDate !== null && situation.cutoff !== null && pastCutoff(deliveryDate, situation.cutoff, situation.timeZone, now)
  if (send?.status === 'held') return late ? { kind: 'obsolete', day } : { kind: 'none' }

  const headsUpFrom = Math.max(0, minutes(situation.at) - HEADS_UP_MINUTES)
  if (minutes(time) < headsUpFrom) return { kind: 'none' }
  // Hard stops, and what someone already said, are recorded without asking.
  if (!situation.allowed) return send ? { kind: 'not_sent', day, deliveryDate, reason: 'turned_off' } : { kind: 'none' }
  if (situation.skipped) return { kind: 'not_sent', day, deliveryDate, reason: 'not_today' }
  if (deliveryDate === null) return { kind: 'not_sent', day, deliveryDate, reason: 'no_delivery_day' }
  if (late) return { kind: 'not_sent', day, deliveryDate, reason: 'cutoff_passed' }
  if (time < situation.at) return send ? { kind: 'none' } : { kind: 'heads_up', day, deliveryDate }
  return { kind: 'due', day, deliveryDate }
}

/** At its time: send, or hold and ask. */
export const decide = (check: SendCheck): { send: true } | { send: false; reason: 'already_ordered' | 'product_gone' } =>
  check.existing ? { send: false, reason: 'already_ordered' } : check.gone > 0 ? { send: false, reason: 'product_gone' } : { send: true }

/** The same send key every time for a favorite's day, so a retry makes one order. */
export async function sendKey(favoriteId: string, day: IsoDate): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`scheduled-send:${favoriteId}:${day}`)))
  const hex = [...bytes.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  // A version 5 shape, as the send's key must be a UUID.
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/** What a person may answer: a held send ("send" or "dont_send"), or one told of ("stop" it, or the whole schedule). */
export const sendAnswers = ['send', 'dont_send', 'stop', 'stop_schedule'] as const
export type SendAnswer = (typeof sendAnswers)[number]

/** Whether an answer fits the send as it is now. */
export function answerFits(status: SendStatus, answer: SendAnswer): boolean {
  if (answer === 'stop_schedule') return true
  if (status === 'held') return answer === 'send' || answer === 'dont_send'
  if (status === 'heads_up') return answer === 'stop'
  return false
}
