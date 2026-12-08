import { type EventChain, type EventChannel, type EventChoice, eventOfStep, type OrderEvent, personHears, resolve, type Side, type TeamGroup } from './events.ts'

/**
 * Who is told of an order's event, on which channels and in which language. The app's defaults
 * live here; a business may change its defaults, which chef events its chefs may hear (per
 * location), and each person their own channels. The office hears every office event (each
 * person picks only the channels); a chef hears only the allowed events they are subscribed to;
 * drivers hear of orders that change what goes on the truck today or tomorrow.
 *
 * Pure, no I/O: the sender reads the data and calls `recipientsOf`.
 */

/** A customer's events the business may turn off per location (`notification_allowances`). */
export const chefEvents = ['order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'invoice_corrected'] as const
/** A customer's events that always reach them: the business canceling their order. */
export const chefAlwaysEvents = ['order_canceled_by_office'] as const
/**
 * What a customer hears of with no order behind it, only once they asked: their reminder to order,
 * and a favorite of their location ready to send (owner, 2026-12-04).
 */
export const customerAskedEvents = ['order_reminder', 'favorite_ready'] as const
/**
 * What only the person named as the signer hears: every invoice signed in their name, on any
 * device, their own included, as a guard against signing in someone's name (owner, 2026-12-04).
 * The business, or a location, may turn it off (`notices.tellSigner`); a person may not.
 */
export const signerEvents = ['signed_for_you'] as const
/**
 * What a customer hears of that told nobody before the events (owner, 2026-12-07): a colleague's
 * order, change or cancel request, an invoice taken back, payments and credits. Off until a level
 * turns them on.
 */
export const customerStepEvents = ['colleague_ordered', 'colleague_changed', 'colleague_cancel_asked', 'customer_invoice_taken_back', 'customer_payment', 'customer_payment_taken_off', 'customer_credit'] as const
/** Every event a customer hears of. */
export const customerEvents = [...chefEvents, ...chefAlwaysEvents, ...customerAskedEvents, ...signerEvents, ...customerStepEvents] as const
export const officeEvents = [
  'order_new',
  'order_changed_by_chef',
  'cancel_requested',
  'order_not_invoiced',
  'delivery_signed',
  'invoice_issued',
  'order_kept',
  'invoice_taken_back',
  'payment_recorded',
  'payment_reversed',
  'credit_changed',
] as const
/** What a driver needs on the road: a new order, its lines changed, canceled, or its day moved. */
export const driverEvents = ['driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved'] as const
export const allEvents = [...customerEvents, ...officeEvents, ...driverEvents] as const
export type ChefEvent = (typeof chefEvents)[number]
export type OfficeEvent = (typeof officeEvents)[number]
export type DriverEvent = (typeof driverEvents)[number]
export type CustomerEvent = (typeof customerEvents)[number]
export type CustomerAskedEvent = (typeof customerAskedEvents)[number]
export type NotificationEvent = CustomerEvent | OfficeEvent | DriverEvent

export const channels = ['in_app', 'email', 'push', 'sms', 'whatsapp'] as const
export type Channel = (typeof channels)[number]
export type Language = 'en' | 'es'
export type Role = 'admin' | 'driver' | 'client'

export const isChefEvent = (event: NotificationEvent): event is ChefEvent => (chefEvents as readonly string[]).includes(event)
/** Any event a customer hears of, those the business may not turn off included. */
export const isCustomerEvent = (event: NotificationEvent): event is CustomerEvent => (customerEvents as readonly string[]).includes(event)
const isStepEvent = (event: NotificationEvent): boolean => (customerStepEvents as readonly string[]).includes(event)
export const isOfficeEvent = (event: NotificationEvent): event is OfficeEvent => (officeEvents as readonly string[]).includes(event)
export const isDriverEvent = (event: NotificationEvent): event is DriverEvent => (driverEvents as readonly string[]).includes(event)

/** The role an event is for: chef events go to clients' people, office events to the office, driver events to drivers. */
export const roleOf = (event: NotificationEvent): Role => (isCustomerEvent(event) ? 'client' : isDriverEvent(event) ? 'driver' : 'admin')

/** The app's own default channels per event, for the role it is for (plan, 2026-11-27). */
export const appDefaults: Record<NotificationEvent, readonly Channel[]> = {
  order_confirmed: ['in_app', 'email', 'push'],
  order_changed_by_office: ['in_app', 'email', 'push'],
  delivery_moved: ['in_app', 'email', 'push'],
  order_delivered: ['in_app', 'email'],
  cancel_answered: ['in_app', 'email', 'push'],
  order_canceled_by_office: ['in_app', 'email', 'push'],
  invoice_corrected: ['in_app', 'email', 'push'],
  order_reminder: ['in_app', 'email', 'push'],
  favorite_ready: ['in_app', 'push'],
  signed_for_you: ['in_app', 'email', 'push'],
  order_new: ['in_app'],
  order_changed_by_chef: ['in_app'],
  cancel_requested: ['in_app', 'push'],
  order_not_invoiced: ['in_app'],
  delivery_signed: ['in_app'],
  invoice_issued: ['in_app'],
  driver_order_new: ['in_app', 'push'],
  driver_order_changed: ['in_app', 'push'],
  driver_order_canceled: ['in_app', 'push'],
  driver_delivery_moved: ['in_app', 'push'],
  order_kept: [],
  invoice_taken_back: [],
  payment_recorded: [],
  payment_reversed: [],
  credit_changed: [],
  colleague_ordered: [],
  colleague_changed: [],
  colleague_cancel_asked: [],
  customer_invoice_taken_back: [],
  customer_payment: [],
  customer_payment_taken_off: [],
  customer_credit: [],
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
  /** The channels the office offers them; in-app is everyone's. */
  channels: readonly Channel[]
  /** A customer with more than one location: their notices name the order's. */
  manyPlaces?: boolean
}

/** A place a location's chef notifications also go, with its own language. */
export interface LocationAddress {
  channel: 'email' | 'sms' | 'whatsapp'
  address: string
  language: Language
}

export interface Audience {
  event: NotificationEvent
  /** The step it tells of (the audit action), when an order's step made it. */
  action?: string
  /** Who did the step: never told of their own step, but for an invoice signed in their name. */
  actorMembershipId: string | null
  /**
   * Who may be told: for a team event, its group's people (and the other group's, where that group
   * has no words of its own for the event); for a customer's, the person who placed the order, or
   * everyone at the location where it says so (each while they may open it).
   */
  people: readonly Person[]
  /** A customer event's location addresses. */
  addresses: readonly LocationAddress[]
  locationId: string
  /** The order's location's settings: the business's, its client's, its own (core/events.ts). */
  chain: EventChain
  /** The people's own choices. */
  choices: readonly (EventChoice & { membershipId: string })[]
  /** The channels the sender can send on now (an adapter and, for texts, a sending number). */
  available: readonly Channel[]
}

export interface Recipient {
  membershipId?: string
  /** Where it goes: an email or a phone. Absent for in-app and push, which go to the person. */
  address?: string
  channel: Channel
  language: Language
  /** Their notice names the order's location: they have more than one. */
  manyPlaces?: boolean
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

/** A person's channel: their own choice, else the default. The in-app list always has every event they hear: it cannot be silenced. */
export function channelOn(person: Pick<Person, 'membershipId' | 'role'>, event: NotificationEvent, channel: Channel, defaults: readonly BusinessDefault[], preferences: readonly Preference[]): boolean {
  if (channel === 'in_app') return true
  const own = preferences.find((value) => value.membershipId === person.membershipId && value.event === event && value.channel === channel)
  return own?.enabled ?? onByDefault(event, person.role, channel, defaults)
}

/** The channels the app can send on now. Texts and WhatsApp join as their senders do. */
export const offeredChannels: readonly Channel[] = ['in_app', 'email', 'push']

/** The channels the office may offer a person; in-app is everyone's, always. */
export const personChannels = ['email', 'push', 'sms', 'whatsapp'] as const satisfies readonly Channel[]
export type PersonChannel = (typeof personChannels)[number]
/** A new person's channels until the office offers more: texts and WhatsApp cost the business per message. */
export const newPersonChannels: readonly PersonChannel[] = ['email', 'push']

/** Whether the business sends on each channel. In-app has no switch: always on. */
export type ChannelOpen = Partial<Record<Channel, boolean>>

/**
 * The channels a person hears on: those the app can send on, which the business has on and the
 * office offers them. In-app always. Their own choices are kept for a channel taken away.
 */
export function offeredChannelsFor(open: ChannelOpen, offered: readonly Channel[], sendable: readonly Channel[] = offeredChannels): Channel[] {
  return sendable.filter((channel) => channel === 'in_app' || (open[channel] === true && offered.includes(channel)))
}

/** One switch a person sees: an event on a channel, on or off for them, and whether it is theirs to change. */
export interface Choice {
  event: NotificationEvent
  channel: Channel
  on: boolean
  /** The in-app list always has every event: it cannot be silenced. Every other channel can. */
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
    person.role === 'admin'
      ? officeEvents.slice(0, 6)
      : person.role === 'client'
        ? customerEvents.filter((event) => !isStepEvent(event) && (!isChefEvent(event) || places.some((place) => chefMayHear(event, place.id, allowances, place.seesChanges))))
        : driverEvents
  return events.flatMap((event) =>
    offered.map((channel) => ({ event, channel, on: channelOn(person, event, channel, defaults, preferences), locked: channel === 'in_app' })),
  )
}

const where = (person: Person, channel: Channel): string | undefined | null =>
  channel === 'email' ? person.email : channel === 'sms' || channel === 'whatsapp' ? person.phone : undefined

/**
 * The event of the history a notification tells of: its step's, else the notification's own. The
 * office and the drivers each have their words for an order's step; a customer theirs.
 */
export function orderEventOf(event: NotificationEvent, action?: string): OrderEvent {
  const stepped = action ? eventOfStep(action) : undefined
  if (stepped) return stepped
  const own: Partial<Record<NotificationEvent, OrderEvent>> = {
    order_not_invoiced: 'not_invoiced',
    order_reminder: 'order_reminder',
    favorite_ready: 'favorite_ready',
    signed_for_you: 'signed_for_you',
    order_new: 'ordered',
    driver_order_new: 'ordered',
    order_changed_by_chef: 'changed',
    driver_order_changed: 'changed',
    order_changed_by_office: 'products_changed',
    delivery_moved: 'day_changed',
    driver_delivery_moved: 'day_changed',
    cancel_requested: 'cancel_asked',
    cancel_answered: 'canceled',
    driver_order_canceled: 'canceled',
    order_canceled_by_office: 'canceled_by_business',
    order_confirmed: 'invoiced',
    invoice_issued: 'invoiced',
    invoice_corrected: 'invoice_corrected',
    order_delivered: 'delivered',
    delivery_signed: 'delivered',
    order_kept: 'kept',
    invoice_taken_back: 'invoice_undone',
    customer_invoice_taken_back: 'invoice_undone',
    payment_recorded: 'payment',
    customer_payment: 'payment',
    payment_reversed: 'payment_taken_off',
    customer_payment_taken_off: 'payment_taken_off',
    credit_changed: 'credit',
    customer_credit: 'credit',
    colleague_ordered: 'ordered',
    colleague_changed: 'changed',
    colleague_cancel_asked: 'cancel_asked',
  }
  return own[event] ?? 'ordered'
}

/**
 * The team's words for each event of the history: the office's and the drivers'. A group without
 * its own hears the other's, when its people ask for it or the business sends it to them.
 */
export const teamWords: Partial<Record<OrderEvent, { office?: NotificationEvent; drivers?: NotificationEvent }>> = {
  ordered: { office: 'order_new', drivers: 'driver_order_new' },
  changed: { office: 'order_changed_by_chef', drivers: 'driver_order_changed' },
  products_changed: { drivers: 'driver_order_changed' },
  day_changed: { drivers: 'driver_delivery_moved' },
  cancel_asked: { office: 'cancel_requested' },
  canceled: { drivers: 'driver_order_canceled' },
  canceled_by_business: { drivers: 'driver_order_canceled' },
  invoiced: { office: 'invoice_issued' },
  invoice_corrected: { office: 'invoice_issued' },
  delivered: { office: 'delivery_signed' },
  not_invoiced: { office: 'order_not_invoiced' },
  kept: { office: 'order_kept' },
  invoice_undone: { office: 'invoice_taken_back' },
  payment: { office: 'payment_recorded' },
  payment_taken_off: { office: 'payment_reversed' },
  credit: { office: 'credit_changed' },
}

/** Whether a team notification also goes to the other group's people: that group has no words of its own for the event. */
export function alsoOtherGroup(event: NotificationEvent, action?: string): boolean {
  const words = teamWords[orderEventOf(event, action)]
  return isDriverEvent(event) ? words?.office === undefined : words?.drivers === undefined
}

/** A person's group on the team. */
const groupOf = (role: Role): TeamGroup => (role === 'driver' ? 'drivers' : 'office')

/**
 * Everyone told of the event, once per channel each, in their own language. The event's settings
 * for the order's location decide the channels; then each person's own choice: In-app and Email
 * reach them when it goes to them, until they turn them off; SMS, WhatsApp and Push once they turn
 * them on (core/events.ts).
 */
export function recipientsOf(audience: Audience): Recipient[] {
  const { event } = audience
  const side: Side = isCustomerEvent(event) ? 'customers' : 'team'
  const happened = orderEventOf(event, audience.action)
  // The team's settings are the business's own: the first of the chain.
  const chain: EventChain = side === 'team' ? audience.chain.slice(0, 1) : audience.chain
  const levelOn = (channel: Channel) => resolve(chain, side, happened, channel as EventChannel).value

  const recipients: Recipient[] = []
  const seen = new Set<string>()
  const add = (recipient: Recipient) => {
    const key = `${recipient.channel}:${(recipient.address ?? recipient.membershipId ?? '').toLowerCase()}`
    if (seen.has(key)) return
    seen.add(key)
    recipients.push(recipient)
  }

  for (const person of audience.people) {
    if ((person.role === 'client') !== (side === 'customers')) continue
    // Never told of their own step, but for signing: the signer is told, whoever saved it.
    if (person.membershipId === audience.actorMembershipId && event !== 'signed_for_you') continue
    const goesToThem = side === 'customers' || resolve(chain, 'team', happened, groupOf(person.role)).value
    for (const channel of audience.available) {
      const choice = audience.choices.find((value) => value.membershipId === person.membershipId && value.event === happened && value.channel === channel)?.on
      if (!personHears(levelOn(channel), channel as EventChannel, goesToThem, choice)) continue
      const address = where(person, channel)
      if (address === null || address === '') continue
      add({ membershipId: person.membershipId, ...(address ? { address } : {}), channel, language: person.language, ...(person.manyPlaces ? { manyPlaces: true } : {}) })
    }
  }
  if (side === 'customers') {
    for (const { channel, address, language } of audience.addresses) {
      if (audience.available.includes(channel) && levelOn(channel)) add({ address, channel, language })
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

/** Changes told once a sitting is over, as one: the office's to the chef, and anyone's to the drivers. */
const bundled = (event: NotificationEvent) => event === 'order_changed_by_office' || event === 'driver_order_changed'

/**
 * Which waiting events to send now and which a later one replaces. Changes to an order are told
 * once the sitting is over, as one: the last of them, five minutes after it.
 */
export function readyEvents<T extends PendingEvent>(events: readonly T[], now: Date): { ready: T[]; replaced: T[]; waiting: T[] } {
  const latest = new Map<string, T>()
  const keyOf = (event: T) => `${event.event}:${event.orderId}`
  for (const event of events) {
    if (!bundled(event.event)) continue
    const known = latest.get(keyOf(event))
    if (!known || Date.parse(event.createdAt) > Date.parse(known.createdAt) || (event.createdAt === known.createdAt && event.id > known.id)) latest.set(keyOf(event), event)
  }
  const ready: T[] = []
  const replaced: T[] = []
  const waiting: T[] = []
  for (const event of events) {
    if (!bundled(event.event)) ready.push(event)
    else if (latest.get(keyOf(event)) !== event) replaced.push(event)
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
  const { today, time } = clockIn(timeZone, now)
  const dayBefore = new Date(`${deliveryDate}T00:00:00Z`)
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1)
  const cutoffDay = dayBefore.toISOString().slice(0, 10)
  return today > cutoffDay || (today === cutoffDay && time >= cutoff.slice(0, 5))
}

/** The day (ISO) and the time ("HH:MM") in a time zone. */
function clockIn(timeZone: string, now: Date): { today: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? ''
  return { today: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` }
}

/**
 * Whether a driver hears of an order: its delivery day, or the day it moved from, is today or
 * tomorrow where the business is. Later orders wait until drivers plan for them.
 */
export function inDriverWindow(days: readonly (string | undefined)[], timeZone: string, now: Date): boolean {
  const { today } = clockIn(timeZone, now)
  const next = new Date(`${today}T12:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  const tomorrow = next.toISOString().slice(0, 10)
  return days.some((day) => day === today || day === tomorrow)
}

/** A line as it goes on the truck: how many, of what. Prices never. */
export interface TruckLine {
  productId: string | null
  quantity: number
  name: { en: string; es: string }
  unit: { en: string; es: string }
}

/** What is on the truck for an order, as one string: the same lines give the same key, whatever their prices. */
export const truckKey = (lines: readonly TruckLine[]): string =>
  lines
    .filter((line) => line.quantity > 0)
    .map((line) => `${line.productId ?? line.name.en}:${line.quantity}`)
    .sort()
    .join('|')

/** One line that changed on the truck since drivers were last told: from 0 is added, to 0 is taken off. */
export interface TruckChange {
  name: { en: string; es: string }
  unit: { en: string; es: string }
  from: number
  to: number
}

/**
 * What changed on the truck since drivers were last told (`lastTold`, a `truckKey`): each line
 * whose quantity changed, was added or was taken off, in the order's own order, then those taken
 * off. A line taken off is named by `named`, from the product; one the key names by itself
 * (a line with no product) keeps that name.
 */
export function truckChanges(lastTold: string, lines: readonly TruckLine[], named: (key: string) => Pick<TruckChange, 'name' | 'unit'> | undefined): TruckChange[] {
  const before = new Map<string, number>()
  for (const part of lastTold.split('|').filter(Boolean)) {
    const at = part.lastIndexOf(':')
    before.set(part.slice(0, at), Number(part.slice(at + 1)))
  }
  const now = lines.filter((line) => line.quantity > 0)
  const keyOf = (line: TruckLine) => line.productId ?? line.name.en
  const changes: TruckChange[] = []
  for (const line of now) {
    const was = before.get(keyOf(line)) ?? 0
    if (was !== line.quantity) changes.push({ name: line.name, unit: line.unit, from: was, to: line.quantity })
  }
  const kept = new Set(now.map(keyOf))
  for (const [key, was] of before) {
    if (kept.has(key)) continue
    const known = named(key) ?? { name: { en: key, es: key }, unit: { en: '', es: '' } }
    changes.push({ ...known, from: was, to: 0 })
  }
  return changes
}
