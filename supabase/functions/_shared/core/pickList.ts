/**
 * The driver's day: the stops in the order they are driven, and what to put on the truck,
 * summed by product or listed by stop. Pure, shared by the screens and the tools an AI agent
 * calls, so "what do I load?" has one answer.
 *
 * A stop is a place, not an order: every order still to deliver at one location is one stop,
 * however many were sent for the day. Its orders keep their own invoices and are signed one by
 * one. What a place already received that day is a stop of its own, marked delivered, so a place
 * shows twice only when more was ordered after a delivery.
 */

import type { DeliveryTime } from './delivery.ts'
import type { Thousandths } from './money.ts'
import type { LocalizedText } from './order.ts'

export interface DriveCategory {
  id: string
  name: LocalizedText
  /** Where the business lists it. */
  position: number
}

/** One order line, as the driver needs it: no price. */
export interface DriveLine {
  /** The order line's id. */
  id: string
  /** Absent for something asked for that is not in the catalog. */
  productId?: string
  name: LocalizedText
  unit?: LocalizedText
  category?: DriveCategory
  quantity: Thousandths
  /** The quantity it had when it was put on the truck; absent when it is not on it. */
  loaded?: Thousandths
}

/** Someone at a place the driver may call. */
export interface DriveContact {
  name: string
  /** `receives` takes deliveries; `orders` orders. */
  role: string
  phone: string
}

export interface DrivePlace {
  id: string
  name: string
  clientName: string
  address: string[]
  /** Those with a phone, whoever receives first. */
  contacts: DriveContact[]
  /** On no route while the business has routes: every driver sees it, and the office should place it. */
  unrouted?: boolean
}

/** One order, as the driver needs it. */
export interface DriveOrder {
  reference: string
  location: DrivePlace
  /** Who sent it. */
  placedBy: string
  /** Their phone, where the office has it. */
  placedByPhone?: string
  deliveryTime?: DeliveryTime
  /** When it was sent, as an ISO timestamp. */
  sentAt: string
  status: 'sent' | 'confirmed' | 'delivered'
  /** Its invoice is issued, so it can be signed at the door. */
  invoiced: boolean
  /** Its invoice is signed already, before delivery: at the door it is only marked delivered. */
  signed?: boolean
  /** Something sent has no price yet: only the office can invoice it. */
  needsPrice: boolean
  /** As it was read: invoicing it names this, so a change made since is caught. */
  revision: number
  /** When it was delivered, as an ISO timestamp. */
  deliveredAt?: string
  lines: DriveLine[]
}

/** One place to go, with its orders: all still to deliver, or all delivered. */
export interface DriveStop {
  /** The place, and whether this is what it already received. */
  key: string
  location: DrivePlace
  delivered: boolean
  /** The earliest time asked for among its orders. */
  deliveryTime?: DeliveryTime
  /** In the order they were sent. */
  orders: DriveOrder[]
  /** For a delivered stop, when the last of its orders was delivered. */
  deliveredAt?: string
}

/** On the truck as it is now. */
export const isLoaded = (line: Pick<DriveLine, 'quantity' | 'loaded'>): boolean => line.loaded !== undefined && line.loaded === line.quantity

/** Put on the truck, then changed by the office: it needs another look. */
export const changedSinceLoaded = (line: Pick<DriveLine, 'quantity' | 'loaded'>): boolean => line.loaded !== undefined && line.loaded !== line.quantity

/** Minutes into the day the stop is expected; a stop at any time comes after the timed ones. */
function startOf(time: DeliveryTime | undefined): number {
  if (!time) return 24 * 60
  const clock = time.kind === 'exact' ? time.at : time.from
  const [hours = 0, minutes = 0] = clock.split(':').map(Number)
  return hours * 60 + minutes
}

const byTimeThenSent = (a: Pick<DriveOrder, 'deliveryTime' | 'sentAt' | 'reference'>, b: Pick<DriveOrder, 'deliveryTime' | 'sentAt' | 'reference'>) =>
  startOf(a.deliveryTime) - startOf(b.deliveryTime) || a.sentAt.localeCompare(b.sentAt) || a.reference.localeCompare(b.reference)

/**
 * The day's stops in the order they are driven: the places still to visit in the order the driver
 * chose (`chosen`, location ids), then any other by the earliest time asked for and the order its
 * first order came in; the delivered ones after them, the latest first.
 */
export function stopsOf(orders: readonly DriveOrder[], chosen: readonly string[] = []): DriveStop[] {
  const groups = new Map<string, DriveOrder[]>()
  for (const order of [...orders].sort((a, b) => a.sentAt.localeCompare(b.sentAt) || a.reference.localeCompare(b.reference))) {
    const key = `${order.location.id}:${order.status === 'delivered' ? 'delivered' : 'open'}`
    groups.set(key, [...(groups.get(key) ?? []), order])
  }
  const stops = [...groups.entries()].map(([key, group]): DriveStop => {
    const [first] = group as [DriveOrder, ...DriveOrder[]]
    const delivered = first.status === 'delivered'
    const earliest = [...group].sort(byTimeThenSent)[0] ?? first
    const lastDelivered = group.map((order) => order.deliveredAt).filter((at): at is string => at !== undefined).sort().at(-1)
    return {
      key,
      location: first.location,
      delivered,
      ...(earliest.deliveryTime ? { deliveryTime: earliest.deliveryTime } : {}),
      orders: group,
      ...(delivered && lastDelivered ? { deliveredAt: lastDelivered } : {}),
    }
  })
  const firstOf = (stop: DriveStop) => [...stop.orders].sort(byTimeThenSent)[0] ?? (stop.orders[0] as DriveOrder)
  const place = new Map(chosen.map((id, index) => [id, index]))
  const rank = (stop: DriveStop) => place.get(stop.location.id) ?? Number.MAX_SAFE_INTEGER
  const open = stops.filter((stop) => !stop.delivered).sort((a, b) => rank(a) - rank(b) || byTimeThenSent(firstOf(a), firstOf(b)))
  const done = stops.filter((stop) => stop.delivered).sort((a, b) => (b.deliveredAt ?? '').localeCompare(a.deliveredAt ?? ''))
  return [...open, ...done]
}

const keyOf = (line: DriveLine) => line.productId ?? `request:${line.name.en.trim().toLowerCase()}|${line.unit?.en.trim().toLowerCase() ?? ''}`

/** One product at one stop, or over the whole day: its lines summed. */
export interface PickItem {
  /** The product, or for a request its words and unit. */
  key: string
  productId?: string
  name: LocalizedText
  unit?: LocalizedText
  category?: DriveCategory
  total: Thousandths
  /** Every order line it sums, so a tick puts them all on the truck. */
  lineIds: string[]
  /** Every line of it is on the truck as it is now. */
  loaded: boolean
  /** Some line changed after it was loaded. */
  changed: boolean
}

/** Sums lines by product, keeping the order they first appear in. */
function sumByProduct(lines: readonly DriveLine[]): PickItem[] {
  const items = new Map<string, PickItem>()
  for (const line of lines) {
    if (line.quantity <= 0) continue
    const key = keyOf(line)
    let item = items.get(key)
    if (!item) {
      item = {
        key,
        ...(line.productId ? { productId: line.productId } : {}),
        name: line.name,
        ...(line.unit ? { unit: line.unit } : {}),
        ...(line.category ? { category: line.category } : {}),
        total: 0,
        lineIds: [],
        loaded: true,
        changed: false,
      }
      items.set(key, item)
    }
    item.total += line.quantity
    item.lineIds.push(line.id)
    item.loaded &&= isLoaded(line)
    item.changed ||= changedSinceLoaded(line)
  }
  return [...items.values()]
}

/** What one stop takes, summed by product over its orders. */
export function stopItems(stop: Pick<DriveStop, 'orders'>): PickItem[] {
  return sumByProduct(stop.orders.flatMap((order) => order.lines))
}

export interface PickProduct extends PickItem {
  /** Where it goes, one entry per stop, in the order the stops are driven. */
  split: { stopKey: string; locationName: string; quantity: Thousandths }[]
}

export interface PickGroup {
  /** The category's id; `requests` for things asked for that are not in the catalog, `other` for products without one. */
  key: string
  /** Absent for requests and for products without a category: the screen names those. */
  name?: LocalizedText
  products: PickProduct[]
}

const openStops = (orders: readonly DriveOrder[], chosen: readonly string[] = []) => stopsOf(orders, chosen).filter((stop) => !stop.delivered)

/**
 * Everything to load, one row per product with its total, grouped the way the business lists its
 * catalog, A to Z inside each group in the person's language. Requests come last.
 */
export function pickByProduct(orders: readonly DriveOrder[], lang: keyof LocalizedText): PickGroup[] {
  const groups = new Map<string, { group: PickGroup; position: number }>()
  const products = new Map<string, PickProduct>()
  for (const stop of openStops(orders)) {
    for (const item of stopItems(stop)) {
      const groupKey = item.productId === undefined ? 'requests' : (item.category?.id ?? 'other')
      let entry = groups.get(groupKey)
      if (!entry) {
        const position = groupKey === 'requests' ? Number.MAX_SAFE_INTEGER : groupKey === 'other' ? Number.MAX_SAFE_INTEGER - 1 : (item.category?.position ?? 0)
        entry = { group: { key: groupKey, ...(item.category && groupKey !== 'requests' ? { name: item.category.name } : {}), products: [] }, position }
        groups.set(groupKey, entry)
      }
      let product = products.get(item.key)
      if (!product) {
        product = { ...item, total: 0, lineIds: [], loaded: true, changed: false, split: [] }
        products.set(item.key, product)
        entry.group.products.push(product)
      }
      product.total += item.total
      product.lineIds.push(...item.lineIds)
      product.loaded &&= item.loaded
      product.changed ||= item.changed
      product.split.push({ stopKey: stop.key, locationName: stop.location.name, quantity: item.total })
    }
  }
  const byName = (a: PickProduct, b: PickProduct) => a.name[lang].localeCompare(b.name[lang], lang, { sensitivity: 'base' })
  return [...groups.values()]
    .sort((a, b) => a.position - b.position || (a.group.name?.[lang] ?? '').localeCompare(b.group.name?.[lang] ?? '', lang))
    .map(({ group }) => ({ ...group, products: group.products.sort(byName) }))
}

export interface PickStop {
  stop: DriveStop
  /** Its number as it is driven. */
  number: number
  items: PickItem[]
}

/** Everything to load, stop by stop, the last stop first: what goes in the truck first comes out last. */
export function pickByStop(orders: readonly DriveOrder[], chosen: readonly string[] = []): PickStop[] {
  return openStops(orders, chosen)
    .map((stop, index) => ({ stop, number: index + 1, items: stopItems(stop) }))
    .filter(({ items }) => items.length > 0)
    .reverse()
}

/** How much is on the truck: rows of the by-product list. */
export function loadProgress(groups: readonly PickGroup[]): { loaded: number; total: number } {
  const all = groups.flatMap((group) => group.products)
  return { loaded: all.filter((product) => product.loaded).length, total: all.length }
}

/** How many stops one directions link may hold on a phone's browser: three on the way and the last. */
export const STOPS_PER_ROUTE = 4

/**
 * Directions in Google Maps from where the phone is to the next stops still to deliver, in the
 * driver's order: a link, so no key or service is needed. A phone's browser takes at most four
 * stops, so it covers the next four; the next link covers the four after.
 */
export function routeLink(stops: readonly DriveStop[]): string | undefined {
  const next = stops.filter((stop) => !stop.delivered && stop.location.address.length > 0).slice(0, STOPS_PER_ROUTE)
  const last = next.at(-1)
  if (!last) return undefined
  const where = (stop: DriveStop) => stop.location.address.join(', ')
  const query = new URLSearchParams({ api: '1', destination: where(last), travelmode: 'driving' })
  if (next.length > 1) query.set('waypoints', next.slice(0, -1).map(where).join('|'))
  return `https://www.google.com/maps/dir/?${query.toString()}`
}

/** Someone to call at a stop, and why them. */
export interface StopCall {
  key: string
  name: string
  phone: string
  /** `receives` and `orders` are the place's own; `sender` sent one of its orders. */
  kind: 'receives' | 'orders' | 'sender'
  /** The order a sender sent. */
  reference?: string
}

/**
 * Everyone the driver may call at a stop, each number once: whoever receives deliveries, whoever
 * orders, then the sender of each of its orders.
 */
export function stopCalls(stop: Pick<DriveStop, 'location' | 'orders'>): StopCall[] {
  const seen = new Set<string>()
  const once = (phone: string) => {
    // The same number written with or without its country code.
    const digits = phone.replace(/\D/g, '').slice(-10)
    if (seen.has(digits)) return false
    seen.add(digits)
    return true
  }
  const place = stop.location.contacts
    .filter((contact) => once(contact.phone))
    .map((contact): StopCall => ({ key: `place:${contact.phone}`, name: contact.name, phone: contact.phone, kind: contact.role === 'receives' ? 'receives' : 'orders' }))
  const senders = stop.orders
    .filter((order): order is DriveOrder & { placedByPhone: string } => order.placedByPhone !== undefined && once(order.placedByPhone))
    .map((order): StopCall => ({ key: `order:${order.reference}`, name: order.placedBy, phone: order.placedByPhone, kind: 'sender', reference: order.reference }))
  return [...place, ...senders]
}
