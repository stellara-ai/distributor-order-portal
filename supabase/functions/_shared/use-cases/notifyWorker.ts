/**
 * What the clock does every minute for notifications: turns each waiting order event into one
 * notification per person and channel (worded in the reader's language), adds the orders still
 * not invoiced after their cutoff, the orders not delivered by their day's end and the invoices
 * overdue, then sends what is due. In-app notifications are in the list
 * as soon as they are made; the other channels go through their adapter, and a failed one is
 * tried again later. Each notification's key is unique, so nothing is made or sent twice.
 */

import { type IsoDate, type Weekday } from '../core/ordering.ts'
import { noticeDay } from '../core/favorites.ts'
import { type AccountEvent, type Audience, type Channel, type ChannelOpen, type CustomerAskedEvent, dedupeKey, deliveryDayOver, inDriverWindow, isAccountEvent, isCustomerEvent, isDriverEvent, MAX_ATTEMPTS, nextTryAfterMs, type NotificationEvent, overdueNotice, pastCutoff, type PendingEvent, readyEvents, offeredChannelsFor, type Recipient, recipientsOf } from '../core/notifications.ts'
import { type MessageFacts, orderButtonWords, settingsButtonWords, type Template, type Variant, wordsFor } from '../core/notificationWords.ts'
import { type WhatsAppMessage, whatsappMessageOf, whatsappReady } from '../core/whatsapp.ts'
import { runScheduledSends, type ScheduledSendStore, type SendNotice } from './scheduledSends.ts'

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
  /** The business's channel switches: nothing goes out on a channel it has off. Each person's own are on them. */
  channels: ChannelOpen
  facts: Omit<MessageFacts, 'variant'>
  templates: Template[]
  /** The order's page for its reader, when the business has a web address. */
  links: { chef?: string; office?: string; driver?: string }
  /**
   * For an invoice signed in someone's name: the delivery whose signed copy goes, attached, to a
   * signer with no account (a contact), who could not open the order without signing in.
   */
  signedCopy?: string
  /** For a driver event: the days that decide whether drivers hear of it, and what is on the truck. */
  driving?: {
    /** The order's delivery day, and the day it moved from. */
    days: (string | undefined)[]
    timeZone: string
    /** The order's lines now, as a key (`truckKey`). */
    truck: string
    /** The lines drivers were last told of for this order, if they were. */
    lastTold?: string
  }
}

export interface Payload {
  title: string
  body: string
  reference: string
  link?: string
  /** What drivers were told is on the truck (`truckKey`), so a change that leaves it so tells them nothing. */
  truck?: string
  /** The order's location, named for a customer with more than one. */
  place?: string
  /** An email's button, where it leads to ordering rather than to an order. */
  open?: string
  /** The signed copy of this delivery, attached to the email (for someone with no account). */
  attachment?: { delivery: string }
  /** A WhatsApp notice's approved template and its blanks. */
  whatsapp?: WhatsAppMessage
}

export interface Outgoing {
  businessId: string
  membershipId?: string
  address?: string
  event: NotificationEvent
  channel: Channel
  language: 'en' | 'es'
  /** None for a reminder or a favorite ready to send. */
  orderId?: string
  payload: Payload
  dedupeKey: string
}

export interface LateCandidate {
  orderId: string
  deliveryDate: string
  cutoff: string
  timeZone: string
}

/** An order not yet delivered or canceled whose delivery day is about now, with where its business is. */
export interface UndeliveredCandidate {
  orderId: string
  businessId: string
  deliveryDate: string
  timeZone: string
}

/** An invoice still owed past its due day, with its order and where its business is. */
export interface OverdueCandidate {
  invoiceId: string
  orderId: string
  businessId: string
  daysOverdue: number
  timeZone: string
}

export interface Claimed {
  id: string
  /** Whose message it is: it goes out with that business's own sender. */
  businessId: string
  channel: Channel
  address: string | null
  membershipId: string | null
  language: 'en' | 'es'
  payload: Payload
  attempts: number
}

export type Finish = { status: 'sent' } | { status: 'failed'; error: string; nextTryAt: string } | { status: 'skipped'; error: string }

/** A reminder (one person's) or a favorite with days (its location's), with where its business is. */
export type AskedCandidate = {
  /** The reminder's or the favorite's own id. */
  id: string
  businessId: string
  locationId: string
  days: Weekday[]
  at: string
  timeZone: string
} & (
  | { event: 'order_reminder'; membershipId: string }
  | { event: 'favorite_ready'; name: string; skipped: IsoDate[] }
  /** A favorite that sends on its own: told it now does, about to, held and asking, or not sent. */
  | { event: SendNotice; name: string; send: { by: string; date?: IsoDate; reference?: string; variant?: Variant; id?: string } }
)

/** Who hears a reminder or a ready favorite, on which channels, in which words; no order behind it. */
export interface AskedContext {
  businessId: string
  audience: Omit<Audience, 'event' | 'actorMembershipId' | 'available'>
  channels: ChannelOpen
  facts: MessageFacts
  templates: Template[]
  /** The ordering screen, when the business has a web address. */
  link?: string
}

/** A team's or an account's step: no order behind it. */
export interface AccountSource {
  businessId: string
  event: AccountEvent
  actorMembershipId: string | null
  details: Record<string, unknown>
}

/** Who hears of a team's or an account's step (whoever manages them), and in which words. */
export interface AccountContext {
  businessId: string
  audience: Omit<Audience, 'event' | 'actorMembershipId' | 'available'>
  channels: ChannelOpen
  facts: Omit<MessageFacts, 'variant'>
  templates: Template[]
  /** The settings it is about, when the business has a web address. */
  link?: string
}

/** A waiting event with what its step recorded. */
export type PendingSource = PendingEvent & Pick<EventSource, 'actorMembershipId' | 'details'> & { businessId: string }

export interface NotifyStore {
  /** Events not yet turned into notifications, the oldest first. */
  pendingEvents(): Promise<PendingSource[]>
  contextOf(source: EventSource): Promise<EventContext>
  accountContext(source: AccountSource): Promise<AccountContext>
  /** Kept once each by its key; in-app ones are kept as sent. */
  add(notifications: Outgoing[]): Promise<void>
  markExpanded(ids: number[]): Promise<void>
  /** Orders still not invoiced whose business has a cutoff, not yet told about. */
  lateCandidates(): Promise<LateCandidate[]>
  /** Orders not delivered or canceled whose delivery day is yesterday, today or tomorrow. */
  undeliveredCandidates(): Promise<UndeliveredCandidate[]>
  /** Invoices still owed past their due day, the newest overdue first. */
  overdueCandidates(): Promise<OverdueCandidate[]>
  /** Which of these keys the clock already looked at. */
  checked(keys: readonly string[]): Promise<Set<string>>
  /** The clock looked at this key, whether or not anyone was told. */
  markChecked(businessId: string, key: string): Promise<void>
  /** What is due to be sent (never in-app); no other run gets the same ones. */
  claim(): Promise<Claimed[]>
  /** Every reminder, and every favorite with days. */
  askedCandidates(): Promise<AskedCandidate[]>
  /** Whether notices with this key's start were made. */
  told(key: string): Promise<boolean>
  /** Whether the location sent an order that day, where its business is. */
  orderedOn(locationId: string, day: IsoDate, timeZone: string): Promise<boolean>
  askedContext(candidate: AskedCandidate): Promise<AskedContext>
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
  /** Sends that failed their last try, as `channel: error`: each is reported once. */
  gaveUp: string[]
}

const variantOf = (event: NotificationEvent, details: Record<string, unknown>): Variant | undefined => {
  if (event === 'cancel_answered') return details.action === 'keep_order' ? 'kept' : 'canceled'
  if (event === 'delivery_signed' && details.outcome === 'exceptions') return 'exceptions'
  if (event === 'invoice_corrected') return details.action === 'revise_invoice' ? 'revised' : 'replaced'
  // Signed on their own device: "You signed".
  if (event === 'signed_for_you') return signedFor(details).self === true ? 'self' : undefined
  return undefined
}

/** In whose name an invoice was signed, and whether the location's other people are told too. */
const signedFor = (details: Record<string, unknown>): { self?: unknown; membership?: unknown; others?: unknown } =>
  typeof details.signed_for === 'object' && details.signed_for !== null ? details.signed_for : {}

/** Told of a signature in someone else's name, on the business's device: "Signed by". */
function othersTold(event: NotificationEvent, details: Record<string, unknown>, recipient: Recipient): boolean {
  const signed = signedFor(details)
  return event === 'signed_for_you' && signed.others === true && recipient.membershipId !== undefined && recipient.membershipId !== signed.membership
}

/** The notifications an event makes: one per reader and channel, in the reader's words. */
export function notificationsOf(source: EventSource, key: string, context: EventContext, available: readonly Channel[]): Outgoing[] {
  const recipients = recipientsOf({ ...context.audience, event: source.event, actorMembershipId: source.actorMembershipId, available })
  const variant = variantOf(source.event, source.details)
  const facts: MessageFacts = { ...context.facts, ...(variant ? { variant } : {}) }
  const link = isCustomerEvent(source.event) ? context.links.chef : isDriverEvent(source.event) ? context.links.driver : context.links.office
  const truck = (source.event === 'driver_order_new' || source.event === 'driver_order_changed') && context.driving ? { truck: context.driving.truck } : {}
  return recipients.flatMap((recipient): Outgoing[] => {
    // Someone with no account gets the signed copy itself, not a link they could not open.
    const attached = context.signedCopy && !recipient.membershipId && recipient.channel === 'email' ? context.signedCopy : undefined
    const said: MessageFacts = attached ? { ...facts, variant: 'attached' } : othersTold(source.event, source.details, recipient) ? { ...facts, variant: 'others' } : facts
    // WhatsApp only with the event's approved template, and only what fits one message.
    const whatsapp = recipient.channel === 'whatsapp' ? whatsappMessageOf(source.event, recipient.language, said, link) : undefined
    if (whatsapp && !('message' in whatsapp)) return []
    return [{
    businessId: context.businessId,
    ...(recipient.membershipId ? { membershipId: recipient.membershipId } : {}),
    ...(recipient.address ? { address: recipient.address } : {}),
    event: source.event,
    channel: recipient.channel,
    language: recipient.language,
    orderId: source.orderId,
    payload: {
      ...wordsFor(source.event, recipient.channel, recipient.language, said, context.templates),
      reference: context.facts.reference,
      ...(attached ? { attachment: { delivery: attached } } : link ? { link } : {}),
      ...truck,
      // Which of their locations, for a customer with several.
      ...(recipient.manyPlaces ? { place: context.facts.location } : {}),
      ...(whatsapp && 'message' in whatsapp ? { whatsapp: whatsapp.message } : {}),
    },
    dedupeKey: dedupeKey(key, recipient),
    }]
  })
}

/** A reminder's or a ready favorite's notices: one per reader and channel, leading to ordering. */
export function askedNotificationsOf(event: CustomerAskedEvent, key: string, context: AskedContext, available: readonly Channel[]): Outgoing[] {
  // No WhatsApp template tells of a reminder or a favorite yet.
  const recipients = recipientsOf({ ...context.audience, event, actorMembershipId: null, available }).filter((recipient) => recipient.channel !== 'whatsapp' || whatsappReady(event))
  return recipients.map((recipient) => ({
    businessId: context.businessId,
    ...(recipient.membershipId ? { membershipId: recipient.membershipId } : {}),
    ...(recipient.address ? { address: recipient.address } : {}),
    event,
    channel: recipient.channel,
    language: recipient.language,
    payload: {
      ...wordsFor(event, recipient.channel, recipient.language, { ...context.facts }, context.templates),
      reference: '',
      ...(context.link ? { link: context.link } : {}),
      open: orderButtonWords[recipient.language][event],
      ...(recipient.manyPlaces ? { place: context.facts.location } : {}),
    },
    dedupeKey: dedupeKey(key, recipient),
  }))
}

/** A team's or an account's notices: one per reader and channel, leading to the settings it is about. Never by text or WhatsApp. */
export function accountNotificationsOf(source: AccountSource, key: string, context: AccountContext, available: readonly Channel[]): Outgoing[] {
  const variant: Variant | undefined =
    source.details.action === 'remove_role' ? 'removed' : source.details.action === 'replace_business_secret' ? 'replaced' : undefined
  const facts: MessageFacts = { ...context.facts, ...(variant ? { variant } : {}) }
  const recipients = recipientsOf({ ...context.audience, event: source.event, actorMembershipId: source.actorMembershipId, available }).filter(
    (recipient) => recipient.channel !== 'whatsapp' && recipient.channel !== 'sms',
  )
  return recipients.map((recipient) => ({
    businessId: context.businessId,
    ...(recipient.membershipId ? { membershipId: recipient.membershipId } : {}),
    ...(recipient.address ? { address: recipient.address } : {}),
    event: source.event,
    channel: recipient.channel,
    language: recipient.language,
    payload: {
      ...wordsFor(source.event, recipient.channel, recipient.language, facts, context.templates),
      reference: '',
      ...(context.link ? { link: context.link, open: settingsButtonWords[recipient.language] } : {}),
    },
    dedupeKey: dedupeKey(key, recipient),
  }))
}

/**
 * Drivers hear of an order only when it is for today or tomorrow (or moved from one of them), and of
 * a change only when what goes on the truck is not what they were last told: pricing a line tells
 * them nothing.
 */
export function driversHear(source: EventSource, context: EventContext, now: Date): boolean {
  const driving = context.driving
  if (!driving || !inDriverWindow(driving.days, driving.timeZone, now)) return false
  return source.event !== 'driver_order_changed' || driving.truck !== driving.lastTold
}

export async function runNotifyWorker({ store, senders, sends, now = () => new Date() }: { store: NotifyStore; senders: Senders; sends?: ScheduledSendStore; now?: () => Date }): Promise<NotifyResult> {
  const result: NotifyResult = { made: 0, sent: 0, failed: 0, problems: [], gaveUp: [] }
  const available: Channel[] = ['in_app', ...(Object.keys(senders) as Channel[])]
  const step = async (name: string, work: () => Promise<void>) => {
    try {
      await work()
    } catch (error) {
      result.problems.push(`${name}: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }
  const make = async (source: EventSource, key: string) => {
    const context = await store.contextOf(source)
    if (isDriverEvent(source.event) && !driversHear(source, context, now())) return
    const made = notificationsOf(source, key, context, offeredChannelsFor(context.channels, available))
    if (made.length > 0) await store.add(made)
    result.made += made.length
  }

  await step('events', async () => {
    const { ready, replaced } = readyEvents(await store.pendingEvents(), now())
    if (replaced.length > 0) await store.markExpanded(replaced.map((event) => event.id))
    for (const { id, businessId, event, orderId, actorMembershipId, details } of ready) {
      await step('event', async () => {
        if (isAccountEvent(event)) {
          const source = { businessId, event, actorMembershipId, details }
          const context = await store.accountContext(source)
          const made = accountNotificationsOf(source, `event:${id}`, context, offeredChannelsFor(context.channels, available))
          if (made.length > 0) await store.add(made)
          result.made += made.length
        } else if (orderId) await make({ event, orderId, actorMembershipId, details }, `event:${id}`)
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
  // Not delivered once the day is over: the office, the drivers and the customers, each their own words.
  await step('undelivered', async () => {
    const due = (await store.undeliveredCandidates()).filter((order) => deliveryDayOver(order.deliveryDate, order.timeZone, now()))
    const keyOf = (order: UndeliveredCandidate) => `delivery_late:${order.orderId}:${order.deliveryDate}`
    const done = await store.checked(due.map(keyOf))
    for (const order of due) {
      if (done.has(keyOf(order))) continue
      await step('undelivered order', async () => {
        for (const event of ['delivery_late', 'driver_delivery_late', 'customer_delivery_late'] as const) {
          await make({ event, orderId: order.orderId, actorMembershipId: null, details: {} }, `${event}:${order.orderId}:${order.deliveryDate}`)
        }
        await store.markChecked(order.businessId, keyOf(order))
      })
    }
  })
  // Overdue in its first week, then still overdue each week: the office, and the client's billing contacts.
  await step('overdue', async () => {
    const due = (await store.overdueCandidates()).flatMap((invoice) => {
      const notice = overdueNotice(invoice.daysOverdue, invoice.timeZone, now())
      return notice ? [{ invoice, notice, key: `${notice.key}:${invoice.invoiceId}` }] : []
    })
    const done = await store.checked(due.map((item) => item.key))
    for (const { invoice, notice, key } of due) {
      if (done.has(key)) continue
      await step('overdue invoice', async () => {
        for (const event of [notice.event, `customer_${notice.event}` as const]) {
          await make({ event, orderId: invoice.orderId, actorMembershipId: null, details: { invoice: invoice.invoiceId } }, `${event}:${invoice.invoiceId}:${key}`)
        }
        await store.markChecked(invoice.businessId, key)
      })
    }
  })
  // Within two hours of its time, on its day, once, and only while the location has not ordered that day.
  await step('asked', async () => {
    for (const candidate of await store.askedCandidates()) {
      await step('asked notice', async () => {
        const day = noticeDay(candidate, candidate.timeZone, now())
        if (!day || (candidate.event === 'favorite_ready' && candidate.skipped.includes(day))) return
        const key = `${candidate.event}:${candidate.id}:${day}`
        if ((await store.told(key)) || (await store.orderedOn(candidate.locationId, day, candidate.timeZone))) return
        const context = await store.askedContext(candidate)
        const made = askedNotificationsOf(candidate.event, key, context, offeredChannelsFor(context.channels, available))
        if (made.length > 0) await store.add(made)
        result.made += made.length
      })
    }
  })
  // Favorites that send on their own: told, sent, held or not sent; each notice once by its key.
  await step('scheduled sends', async () => {
    if (!sends) return
    const done = await runScheduledSends({
      store: sends,
      now,
      tell: async (event, favorite, key, facts) => {
        if (await store.told(key)) return []
        const candidate: AskedCandidate = {
          event,
          id: favorite.id,
          businessId: favorite.businessId,
          locationId: favorite.locationId,
          days: favorite.days,
          at: favorite.at,
          timeZone: favorite.timeZone,
          name: favorite.name,
          send: { by: favorite.setBy.name, ...(facts.date ? { date: facts.date } : {}), ...(facts.reference ? { reference: facts.reference } : {}), ...(facts.variant ? { variant: facts.variant } : {}), ...(facts.sendId ? { id: facts.sendId } : {}) },
        }
        const context = await store.askedContext(candidate)
        const made = askedNotificationsOf(event, key, context, offeredChannelsFor(context.channels, available))
        if (made.length > 0) await store.add(made)
        result.made += made.length
        const told = new Map<string, string[]>()
        for (const notice of made) if (notice.membershipId) told.set(notice.membershipId, [...(told.get(notice.membershipId) ?? []), notice.channel])
        return [...told].map(([membershipId, channels]) => ({ membershipId, channels }))
      },
    })
    result.problems.push(...done.problems.map((problem) => `scheduled send ${problem}`))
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
          if (outcome.status === 'failed' && message.attempts >= MAX_ATTEMPTS) result.gaveUp.push(`${message.channel}: ${words}`)
          throw error
        }
        await store.finish(message.id, { status: 'sent' })
        result.sent += 1
      })
    }
  })
  return result
}
