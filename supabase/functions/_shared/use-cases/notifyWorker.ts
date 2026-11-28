/**
 * What the clock does every minute for notifications: turns each waiting order event into one
 * notification per person and channel (worded in the reader's language), adds the orders still
 * not invoiced after their cutoff, then sends what is due. In-app notifications are in the list
 * as soon as they are made; the other channels go through their adapter, and a failed one is
 * tried again later. Each notification's key is unique, so nothing is made or sent twice.
 */

import { type Audience, type Channel, dedupeKey, isChefEvent, MAX_ATTEMPTS, nextTryAfterMs, type NotificationEvent, pastCutoff, type PendingEvent, readyEvents, recipientsOf } from '../core/notifications.ts'
import { type MessageFacts, type Template, type Variant, wordsFor } from '../core/notificationWords.ts'

export interface EventSource {
  event: NotificationEvent
  orderId: string
  actorMembershipId: string | null
  /** The step's own details: its action, how a delivery was signed. */
  details: Record<string, unknown>
}

/** Everything about an order event's audience and wording, read from the database. */
export interface EventContext {
  businessId: string
  audience: Omit<Audience, 'event' | 'actorMembershipId' | 'available'>
  facts: Omit<MessageFacts, 'variant'>
  templates: Template[]
  /** The order's page for its reader, when the business has a web address. */
  links: { chef?: string; office?: string }
}

export interface Payload {
  title: string
  body: string
  reference: string
  link?: string
}

export interface Outgoing {
  businessId: string
  membershipId?: string
  address?: string
  event: NotificationEvent
  channel: Channel
  language: 'en' | 'es'
  orderId: string
  payload: Payload
  dedupeKey: string
}

export interface LateCandidate {
  orderId: string
  deliveryDate: string
  cutoff: string
  timeZone: string
}

export interface Claimed {
  id: string
  channel: Channel
  address: string | null
  membershipId: string | null
  language: 'en' | 'es'
  payload: Payload
  attempts: number
}

export type Finish = { status: 'sent' } | { status: 'failed'; error: string; nextTryAt: string } | { status: 'skipped'; error: string }

/** A waiting event with what its step recorded. */
export type PendingSource = PendingEvent & Pick<EventSource, 'actorMembershipId' | 'details'>

export interface NotifyStore {
  /** Events not yet turned into notifications, the oldest first. */
  pendingEvents(): Promise<PendingSource[]>
  contextOf(source: EventSource): Promise<EventContext>
  /** Kept once each by its key; in-app ones are kept as sent. */
  add(notifications: Outgoing[]): Promise<void>
  markExpanded(ids: number[]): Promise<void>
  /** Orders still not invoiced whose business has a cutoff, not yet told about. */
  lateCandidates(): Promise<LateCandidate[]>
  /** What is due to be sent (never in-app); no other run gets the same ones. */
  claim(): Promise<Claimed[]>
  finish(id: string, outcome: Finish): Promise<void>
}

/** One adapter per channel; a channel without one is never chosen. */
export type Senders = Partial<Record<Exclude<Channel, 'in_app'>, (message: Claimed) => Promise<void>>>

/** A send that can never succeed (no address, refused as invalid): marked skipped, not tried again. */
export class UndeliverableError extends Error {}

export interface NotifyResult {
  made: number
  sent: number
  failed: number
  problems: string[]
}

const variantOf = (event: NotificationEvent, details: Record<string, unknown>): Variant | undefined => {
  if (event === 'cancel_answered') return details.action === 'keep_order' ? 'kept' : 'canceled'
  if (event === 'delivery_signed' && details.outcome === 'exceptions') return 'exceptions'
  return undefined
}

/** The notifications an event makes: one per reader and channel, in the reader's words. */
export function notificationsOf(source: EventSource, key: string, context: EventContext, available: readonly Channel[]): Outgoing[] {
  const recipients = recipientsOf({ ...context.audience, event: source.event, actorMembershipId: source.actorMembershipId, available })
  const variant = variantOf(source.event, source.details)
  const facts: MessageFacts = { ...context.facts, ...(variant ? { variant } : {}) }
  const link = isChefEvent(source.event) ? context.links.chef : context.links.office
  return recipients.map((recipient) => ({
    businessId: context.businessId,
    ...(recipient.membershipId ? { membershipId: recipient.membershipId } : {}),
    ...(recipient.address ? { address: recipient.address } : {}),
    event: source.event,
    channel: recipient.channel,
    language: recipient.language,
    orderId: source.orderId,
    payload: { ...wordsFor(source.event, recipient.channel, recipient.language, facts, context.templates), reference: context.facts.reference, ...(link ? { link } : {}) },
    dedupeKey: dedupeKey(key, recipient),
  }))
}

export async function runNotifyWorker({ store, senders, now = () => new Date() }: { store: NotifyStore; senders: Senders; now?: () => Date }): Promise<NotifyResult> {
  const result: NotifyResult = { made: 0, sent: 0, failed: 0, problems: [] }
  const available: Channel[] = ['in_app', ...(Object.keys(senders) as Channel[])]
  const step = async (name: string, work: () => Promise<void>) => {
    try {
      await work()
    } catch (error) {
      result.problems.push(`${name}: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }
  const make = async (source: EventSource, key: string) => {
    const made = notificationsOf(source, key, await store.contextOf(source), available)
    if (made.length > 0) await store.add(made)
    result.made += made.length
  }

  await step('events', async () => {
    const { ready, replaced } = readyEvents(await store.pendingEvents(), now())
    if (replaced.length > 0) await store.markExpanded(replaced.map((event) => event.id))
    for (const { id, event, orderId, actorMembershipId, details } of ready) {
      await step('event', async () => {
        await make({ event, orderId, actorMembershipId, details }, `event:${id}`)
        await store.markExpanded([id])
      })
    }
  })
  await step('late', async () => {
    for (const late of await store.lateCandidates()) {
      if (!pastCutoff(late.deliveryDate, late.cutoff, late.timeZone, now())) continue
      await step('late order', () => make({ event: 'order_not_invoiced', orderId: late.orderId, actorMembershipId: null, details: {} }, `late:${late.orderId}:${late.deliveryDate}`))
    }
  })
  await step('send', async () => {
    if (Object.keys(senders).length === 0) return
    for (const message of await store.claim()) {
      await step('message', async () => {
        const send = senders[message.channel as Exclude<Channel, 'in_app'>]
        try {
          if (!send) throw new UndeliverableError(`No sender for ${message.channel}`)
          await send(message)
        } catch (error) {
          const words = (error instanceof Error ? error.message : 'unknown').slice(0, 500)
          // After the last try it stays failed: the claim takes no message with every try made.
          const wait = message.attempts >= MAX_ATTEMPTS ? 0 : nextTryAfterMs(message.attempts)
          const outcome: Finish =
            error instanceof UndeliverableError ? { status: 'skipped', error: words } : { status: 'failed', error: words, nextTryAt: new Date(now().getTime() + wait).toISOString() }
          await store.finish(message.id, outcome)
          result.failed += 1
          throw error
        }
        await store.finish(message.id, { status: 'sent' })
        result.sent += 1
      })
    }
  })
  return result
}
