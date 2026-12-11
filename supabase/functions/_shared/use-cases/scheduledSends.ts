/**
 * Favorites that send on their own (owner, 2026-12-09; the rules in core/scheduledSends.ts). The clock
 * runs `runScheduledSends` each minute with the notification worker: it tells, sends, holds and asks,
 * or records why not, once a step a day. A person answers a held send, or stops one, through
 * `answerScheduledSend`. A send goes through `submitOrder` in the name of whoever set it, so every rule
 * of an order holds (the person may still order there, the business delivers that day, the business's
 * prices of the day).
 */

import * as z from 'zod'

import { clockAt, type FavoriteLine } from '../core/favorites.ts'
import type { CustomerFeature } from '../core/customerFeatures.ts'
import type { Variant } from '../core/notificationWords.ts'
import { RefusedError } from '../core/orderInput.ts'
import { pastCutoff } from '../core/notifications.ts'
import type { IsoDate, Weekday } from '../core/ordering.ts'
import { decide, nextStep, sendAnswers, type SendReason, type SendStatus, sendKey } from '../core/scheduledSends.ts'
import { type ChefOrderStore, parsed, submitOrder } from './chefOrders.ts'

/** A favorite set to send on its own, with what the clock needs to know about it. */
export interface SendCandidate {
  id: string
  businessId: string
  locationId: string
  name: string
  lines: FavoriteLine[]
  days: Weekday[]
  at: string
  timeZone: string
  cutoff: string | null
  deliveryWeekdays: Weekday[]
  /** The business and the client allow it. */
  allowed: boolean
  /** Who set it: the order goes in their name. */
  setBy: { userId: string; name: string }
  /** Everyone has been told it now sends on its own. */
  told: boolean
  /** Days someone said "Not today". */
  skipped: IsoDate[]
  /** Its sends, by day, as kept. */
  sends: { id: string; day: IsoDate; status: SendStatus; deliveryDate: IsoDate | null }[]
}

export interface SendRecord {
  status: SendStatus
  reason?: SendReason
  deliveryDate: IsoDate | null
  existing?: string
  reference?: string
}

/** The notice events the clock tells of. */
export type SendNotice = 'favorite_auto_on' | 'favorite_heads_up' | 'favorite_held' | 'favorite_not_sent'

export interface ScheduledSendStore {
  candidates(): Promise<SendCandidate[]>
  /** The order already there for the delivery day (not canceled), and how many of these products the business no longer lists. */
  check(candidate: SendCandidate, deliveryDate: IsoDate): Promise<{ existing?: string; gone: number }>
  /** Keeps the day's send as it now is; gives its id. */
  record(candidate: SendCandidate, day: IsoDate, record: SendRecord): Promise<string>
  /** Whom a send told or asked, and how, kept with it. */
  asked(sendId: string, told: Told[]): Promise<void>
  /** The store that sends in the name of whoever set it. */
  ordersAs(userId: string): ChefOrderStore
  /** The order it made shows it came from this send. */
  markOrder(locationId: string, reference: string, sendId: string): Promise<void>
  markTold(favoriteId: string): Promise<void>
}

/** One person told, and on which channels. */
export interface Told {
  membershipId: string
  channels: string[]
}

/** Tells the location's people; gives who was told. */
export type Tell = (
  notice: SendNotice,
  candidate: SendCandidate,
  key: string,
  facts: { date?: IsoDate; reference?: string; variant?: Variant; sendId?: string },
) => Promise<Told[]>

/** Why a send held, as its notice says it. */
const heldVariant = (reason: SendReason): Variant | undefined => (reason === 'product_gone' ? 'gone' : reason === 'cannot_order' ? 'person' : undefined)
/** Not sent for one of these, someone is told: they expected it to go. Not today, stopped or turned off: someone chose it. */
const notSentVariant: Partial<Record<SendReason, Variant>> = { no_delivery_day: 'no_day', cutoff_passed: 'late', no_answer: 'unanswered' }

export async function runScheduledSends({ store, tell, now = () => new Date() }: { store: ScheduledSendStore; tell: Tell; now?: () => Date }): Promise<{ sent: number; held: number; problems: string[] }> {
  const result = { sent: 0, held: 0, problems: [] as string[] }
  for (const candidate of await store.candidates()) {
    try {
      if (candidate.allowed && !candidate.told) {
        await tell('favorite_auto_on', candidate, `favorite_auto_on:${candidate.id}:${now().toISOString().slice(0, 16)}`, {})
        await store.markTold(candidate.id)
      }
      const { day } = clockAt(candidate.timeZone, now())
      // Held on an earlier day (a Friday's, for Monday): over once ordering for its delivery day closes.
      for (const earlier of candidate.sends) {
        if (earlier.day === day || earlier.status !== 'held' || !earlier.deliveryDate || !candidate.cutoff) continue
        if (!pastCutoff(earlier.deliveryDate, candidate.cutoff, candidate.timeZone, now())) continue
        const id = await store.record(candidate, earlier.day, { status: 'not_sent', reason: 'no_answer', deliveryDate: earlier.deliveryDate })
        await tell('favorite_not_sent', candidate, `favorite_not_sent:${candidate.id}:${earlier.day}`, { date: earlier.deliveryDate, variant: 'unanswered', sendId: id })
      }
      const kept = candidate.sends.find((send) => send.day === day)
      const step = nextStep({ ...candidate, ...(kept ? { send: kept } : {}), skipped: candidate.skipped.includes(day) }, now())
      if (step.kind === 'none') continue
      const key = (what: string) => `${what}:${candidate.id}:${step.day}`

      if (step.kind === 'heads_up') {
        const id = await store.record(candidate, step.day, { status: 'heads_up', deliveryDate: step.deliveryDate })
        const told = await tell('favorite_heads_up', candidate, key('favorite_heads_up'), { date: step.deliveryDate, sendId: id })
        if (told.length > 0) await store.asked(id, told)
      } else if (step.kind === 'not_sent' || step.kind === 'obsolete') {
        const reason: SendReason = step.kind === 'obsolete' ? 'no_answer' : step.reason
        const deliveryDate = step.kind === 'obsolete' ? (kept?.deliveryDate ?? null) : step.deliveryDate
        const id = await store.record(candidate, step.day, { status: 'not_sent', reason, deliveryDate })
        const variant = notSentVariant[reason]
        // Who was asked when it held stays with it: this notice only tells them it is over.
        if (variant) await tell('favorite_not_sent', candidate, key('favorite_not_sent'), { ...(deliveryDate ? { date: deliveryDate } : {}), variant, sendId: id })
      } else {
        const orders = store.ordersAs(candidate.setBy.userId)
        const submitKey = await sendKey(candidate.id, step.day)
        // Sent on an earlier run that stopped before keeping it: that order is this send's, not one already there.
        const already = await orders.submitted(candidate.locationId, submitKey)
        if (already) {
          const id = await store.record(candidate, step.day, { status: 'sent', deliveryDate: step.deliveryDate, reference: already.reference })
          await store.markOrder(candidate.locationId, already.reference, id)
          result.sent += 1
          continue
        }
        const check = await store.check(candidate, step.deliveryDate)
        const verdict = decide(check)
        let held: SendReason | undefined = verdict.send ? undefined : verdict.reason
        if (verdict.send) {
          try {
            const order = await submitOrder(orders, {
              submitKey,
              locationId: candidate.locationId,
              deliveryDate: step.deliveryDate,
              deliveryTime: null,
              note: '',
              lines: candidate.lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
              requests: [],
              favoriteId: candidate.id,
            })
            const id = await store.record(candidate, step.day, { status: 'sent', deliveryDate: step.deliveryDate, reference: order.reference })
            await store.markOrder(candidate.locationId, order.reference, id)
            result.sent += 1
          } catch (error) {
            if (!(error instanceof RefusedError)) throw error
            // The person may no longer order there; else a product or the day the order rules refuse.
            held = error.refusal === 'not_allowed' ? 'cannot_order' : 'product_gone'
          }
        }
        if (held) {
          const id = await store.record(candidate, step.day, { status: 'held', reason: held, deliveryDate: step.deliveryDate, ...(check.existing ? { existing: check.existing } : {}) })
          const variant = heldVariant(held)
          const told = await tell('favorite_held', candidate, key('favorite_held'), { date: step.deliveryDate, ...(check.existing ? { reference: check.existing } : {}), ...(variant ? { variant } : {}), sendId: id })
          if (told.length > 0) await store.asked(id, told)
          result.held += 1
        }
      }
    } catch (error) {
      result.problems.push(`${candidate.id}: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }
  return result
}

/** A person's own sends, for answering. */
export interface SendAnswerStore {
  /** The send, when the person may order at its location. */
  send(id: string): Promise<{ id: string; locationId: string; favoriteId: string | null; day: IsoDate; deliveryDate: IsoDate | null; status: SendStatus; lines: FavoriteLine[] } | undefined>
  features(locationId: string): Promise<Record<CustomerFeature, boolean> | undefined>
  /** Saves the answer; with "send", the order the person's send made. Gives the send's status after. */
  answer(id: string, answer: (typeof sendAnswers)[number], reference?: string): Promise<SendStatus>
}

const answerInput = z.object({ id: z.uuid(), answer: z.enum(sendAnswers) })

/**
 * "Send it" sends the favorite as the person's own order, for the send's delivery day, without what
 * the business no longer lists; "Don't send", "Stop this one" and "Stop sending on its own" are kept
 * with who said them. Stopping always works; sending needs the business to still allow favorites.
 */
export async function answerScheduledSend(store: SendAnswerStore, orders: ChefOrderStore, raw: unknown): Promise<{ id: string; status: SendStatus; reference?: string }> {
  const { id, answer } = parsed(answerInput, raw)
  const send = await store.send(id)
  if (!send) throw new RefusedError('not_allowed')
  if (answer !== 'send') return { id, status: await store.answer(id, answer) }
  if (send.status !== 'held' || !send.deliveryDate) throw new RefusedError('stale')
  const features = await store.features(send.locationId)
  if (!features?.favorites) throw new RefusedError('not_allowed', 'The business has turned this off.')
  const listed = new Set((await orders.products(send.locationId, send.lines.map((line) => line.productId))).map((product) => product.productId))
  const lines = send.lines.filter((line) => listed.has(line.productId))
  if (lines.length === 0) throw new RefusedError('invalid', 'None of its products is listed now.')
  const order = await submitOrder(orders, {
    submitKey: await sendKey(send.favoriteId ?? send.id, send.day),
    locationId: send.locationId,
    deliveryDate: send.deliveryDate,
    deliveryTime: null,
    note: '',
    lines,
    requests: [],
    ...(send.favoriteId ? { favoriteId: send.favoriteId } : {}),
  })
  return { id, status: await store.answer(id, 'send', order.reference), reference: order.reference }
}
