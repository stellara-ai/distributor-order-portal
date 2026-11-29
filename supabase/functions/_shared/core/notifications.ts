/**
 * Who is told of an order's event, on which channels and in which language. The app's defaults
 * live here; a business may change its defaults, which chef events its chefs may hear (per
 * location), and each person their own channels. The office hears every office event (each
 * person picks only the channels); a chef hears only the allowed events they are subscribed to.
 *
 * Pure, no I/O: the sender reads the data and calls `recipientsOf`.
 */

export const chefEvents = ['order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered'] as const
export const officeEvents = ['order_new', 'order_changed_by_chef', 'cancel_requested', 'order_not_invoiced', 'delivery_signed'] as const
export type ChefEvent = (typeof chefEvents)[number]
export type OfficeEvent = (typeof officeEvents)[number]
export type NotificationEvent = ChefEvent | OfficeEvent

export const channels = ['in_app', 'email', 'push', 'sms', 'whatsapp'] as const
export type Channel = (typeof channels)[number]
export type Language = 'en' | 'es'
export type Role = 'admin' | 'driver' | 'client'

export const isChefEvent = (event: NotificationEvent): event is ChefEvent => (chefEvents as readonly string[]).includes(event)

/** The role an event is for: chef events go to clients' people, office events to the office. */
export const roleOf = (event: NotificationEvent): Role => (isChefEvent(event) ? 'client' : 'admin')

/** The app's own default channels per event, for the role it is for (plan, 2026-11-27). */
export const appDefaults: Record<NotificationEvent, readonly Channel[]> = {
  order_confirmed: ['in_app', 'email', 'push'],
  order_changed_by_office: ['in_app', 'email', 'push'],
  delivery_moved: ['in_app', 'email', 'push'],
  order_delivered: ['in_app', 'email'],
  cancel_answered: ['in_app', 'email', 'push'],
  order_new: ['in_app'],
  order_changed_by_chef: ['in_app'],
  cancel_requested: ['in_app', 'push'],
  order_not_invoiced: ['in_app'],
  delivery_signed: ['in_app'],
}

export interface BusinessDefault {
  event: NotificationEvent
  role: Role
  channel: Channel
  enabled: boolean
}

export interface Preference {
  membershipId: string
  event: NotificationEvent
  channel: Channel
  enabled: boolean
}

/** Location null: the whole business. */
export interface Allowance {
  locationId: string | null
  event: ChefEvent
  allowed: boolean
}

export interface Person {
  membershipId: string
  role: Role
  language: Language
  email: string
  phone: string | null
}

/** A place a location's chef notifications also go, with its own language. */
export interface LocationAddress {
  channel: 'email' | 'sms' | 'whatsapp'
  address: string
  language: Language
}

export interface Audience {
  event: NotificationEvent
  /** Who did the step: never told of their own step. */
  actorMembershipId: string | null
  /** For an office event, the office; for a chef event, the person who placed the order (when still a member). */
  people: readonly Person[]
  /** A chef event's location addresses. */
  addresses: readonly LocationAddress[]
  locationId: string
  /** Whether the location shows its chefs the history of changes. */
  clientSeesChanges: boolean
  businessDefaults: readonly BusinessDefault[]
  preferences: readonly Preference[]
  allowances: readonly Allowance[]
  /** The channels the sender can send on now (an adapter and, for texts, a sending number). */
  available: readonly Channel[]
}

export interface Recipient {
  membershipId?: string
  /** Where it goes: an email or a phone. Absent for in-app and push, which go to the person. */
  address?: string
  channel: Channel
  language: Language
}

/** A chef event is heard only where the business allows it: the location's answer, else the business's, else yes. */
export function chefMayHear(event: ChefEvent, locationId: string, allowances: readonly Allowance[], clientSeesChanges: boolean): boolean {
  if (event === 'order_changed_by_office' && !clientSeesChanges) return false
  const own = allowances.find((allowance) => allowance.event === event && allowance.locationId === locationId)
  const business = allowances.find((allowance) => allowance.event === event && allowance.locationId === null)
  return (own ?? business)?.allowed ?? true
}

/** Whether a role hears an event on a channel by default: the business's answer, else the app's. */
export function onByDefault(event: NotificationEvent, role: Role, channel: Channel, defaults: readonly BusinessDefault[]): boolean {
  const own = defaults.find((value) => value.event === event && value.role === role && value.channel === channel)
  return own?.enabled ?? appDefaults[event].includes(channel)
}

/** A person's channel: their own choice, else the default. The office's in-app list always has every office event. */
export function channelOn(person: Pick<Person, 'membershipId' | 'role'>, event: NotificationEvent, channel: Channel, defaults: readonly BusinessDefault[], preferences: readonly Preference[]): boolean {
  if (channel === 'in_app' && !isChefEvent(event)) return true
  const own = preferences.find((value) => value.membershipId === person.membershipId && value.event === event && value.channel === channel)
  return own?.enabled ?? onByDefault(event, person.role, channel, defaults)
}

/** The channels a person may choose now: those the app can send on. Push and texts join as their senders do. */
export const offeredChannels: readonly Channel[] = ['in_app', 'email']

/** One switch a person sees: an event on a channel, on or off for them, and whether it is theirs to change. */
export interface Choice {
  event: NotificationEvent
  channel: Channel
  on: boolean
  /** The office's in-app list always has every office event. */
  locked: boolean
}

/** A chef's location, and whether it shows its chefs the history of changes. */
export interface ChefPlace {
  id: string
  seesChanges: boolean
}

/**
 * What a person may choose, and how each stands for them now: the office every office event; a chef
 * the chef events the business allows at one of their locations at least; a driver nothing yet.
 */
export function choicesFor(
  person: Pick<Person, 'membershipId' | 'role'>,
  places: readonly ChefPlace[],
  allowances: readonly Allowance[],
  defaults: readonly BusinessDefault[],
  preferences: readonly Preference[],
  offered: readonly Channel[] = offeredChannels,
): Choice[] {
  const events: readonly NotificationEvent[] =
    person.role === 'admin' ? officeEvents : person.role === 'client' ? chefEvents.filter((event) => places.some((place) => chefMayHear(event, place.id, allowances, place.seesChanges))) : []
  return events.flatMap((event) =>
    offered.map((channel) => ({ event, channel, on: channelOn(person, event, channel, defaults, preferences), locked: channel === 'in_app' && !isChefEvent(event) })),
  )
}

const where = (person: Person, channel: Channel): string | undefined | null =>
  channel === 'email' ? person.email : channel === 'sms' || channel === 'whatsapp' ? person.phone : undefined

/** Everyone told of the event, once per channel each, in their own language. */
export function recipientsOf(audience: Audience): Recipient[] {
  const { event } = audience
  const role = roleOf(event)
  if (isChefEvent(event) && !chefMayHear(event, audience.locationId, audience.allowances, audience.clientSeesChanges)) return []

  const recipients: Recipient[] = []
  const seen = new Set<string>()
  const add = (recipient: Recipient) => {
    const key = `${recipient.channel}:${(recipient.address ?? recipient.membershipId ?? '').toLowerCase()}`
    if (seen.has(key)) return
    seen.add(key)
    recipients.push(recipient)
  }

  for (const person of audience.people) {
    if (person.role !== role || person.membershipId === audience.actorMembershipId) continue
    for (const channel of audience.available) {
      if (!channelOn(person, event, channel, audience.businessDefaults, audience.preferences)) continue
      const address = where(person, channel)
      if (address === null || address === '') continue
      add({ membershipId: person.membershipId, ...(address ? { address } : {}), channel, language: person.language })
    }
  }
  if (isChefEvent(event)) {
    for (const { channel, address, language } of audience.addresses) {
      if (audience.available.includes(channel) && onByDefault(event, 'client', channel, audience.businessDefaults)) add({ address, channel, language })
    }
  }
  return recipients
}

/** The key that makes a notification once only: the event, who, and the channel. */
export const dedupeKey = (source: string, recipient: Recipient): string =>
  `${source}:${recipient.membershipId ?? recipient.address?.toLowerCase()}:${recipient.channel}`.slice(0, 300)

/** Office changes this close together are one sitting, told as one notification. */
export const SITTING_MS = 5 * 60_000

export interface PendingEvent {
  id: number
  event: NotificationEvent
  orderId: string
  createdAt: string
}

/**
 * Which waiting events to send now and which a later one replaces. The office's changes to an
 * order are told once the sitting is over, as one: the last of them, five minutes after it.
 */
export function readyEvents<T extends PendingEvent>(events: readonly T[], now: Date): { ready: T[]; replaced: T[]; waiting: T[] } {
  const latest = new Map<string, T>()
  for (const event of events) {
    if (event.event !== 'order_changed_by_office') continue
    const known = latest.get(event.orderId)
    if (!known || Date.parse(event.createdAt) > Date.parse(known.createdAt) || (event.createdAt === known.createdAt && event.id > known.id)) latest.set(event.orderId, event)
  }
  const ready: T[] = []
  const replaced: T[] = []
  const waiting: T[] = []
  for (const event of events) {
    if (event.event !== 'order_changed_by_office') ready.push(event)
    else if (latest.get(event.orderId) !== event) replaced.push(event)
    else if (now.getTime() - Date.parse(event.createdAt) >= SITTING_MS) ready.push(event)
    else waiting.push(event)
  }
  return { ready, replaced, waiting }
}

/** How long a failed send waits before the next try, by the tries made so far. */
export function nextTryAfterMs(attempts: number): number {
  const minutes = [1, 5, 15, 60, 180][Math.max(0, attempts - 1)] ?? 360
  return minutes * 60_000
}

/** Six tries, then it stays failed. */
export const MAX_ATTEMPTS = 6

/**
 * An order is late when it is still not invoiced once the business's cutoff for its delivery
 * day has passed: the cutoff on the day before, in the business's time zone. Dates are ISO days.
 */
export function pastCutoff(deliveryDate: string, cutoff: string, timeZone: string, now: Date): boolean {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? ''
  const today = `${part('year')}-${part('month')}-${part('day')}`
  const time = `${part('hour')}:${part('minute')}`
  const dayBefore = new Date(`${deliveryDate}T00:00:00Z`)
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1)
  const cutoffDay = dayBefore.toISOString().slice(0, 10)
  return today > cutoffDay || (today === cutoffDay && time >= cutoff.slice(0, 5))
}
