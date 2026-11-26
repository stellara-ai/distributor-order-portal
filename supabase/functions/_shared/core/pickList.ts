/**
 * The driver's day: the stops in the order they are driven, and what to put on the truck,
 * summed by product or listed by stop. Pure, shared by the screens and the tools an AI agent
 * calls, so "what do I load?" has one answer.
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

export interface DriveStop {
  reference: string
  location: { id: string; name: string; clientName: string; address: string[]; phone?: string }
  deliveryTime?: DeliveryTime
  /** When it was sent, as an ISO timestamp. */
  sentAt: string
  status: 'sent' | 'confirmed' | 'delivered'
  /** Its invoice is issued, so it can be signed at the door. */
  invoiced: boolean
  /** When it was delivered, as an ISO timestamp. */
  deliveredAt?: string
  lines: DriveLine[]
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

/** The stops in the order they are driven: by the time asked for, then the order they came in. Delivered ones keep their place. */
export function stopsInOrder<Stop extends Pick<DriveStop, 'deliveryTime' | 'sentAt' | 'reference'>>(stops: readonly Stop[]): Stop[] {
  return [...stops].sort(
    (a, b) => startOf(a.deliveryTime) - startOf(b.deliveryTime) || a.sentAt.localeCompare(b.sentAt) || a.reference.localeCompare(b.reference),
  )
}

/** What is still to go out: not delivered, and more than nothing. */
function toLoad(stops: readonly DriveStop[]): { stop: DriveStop; line: DriveLine }[] {
  return stopsInOrder(stops.filter((stop) => stop.status !== 'delivered')).flatMap((stop) =>
    stop.lines.filter((line) => line.quantity > 0).map((line) => ({ stop, line })),
  )
}

export interface PickProduct {
  /** The product, or for a request its words and unit. */
  key: string
  name: LocalizedText
  unit?: LocalizedText
  total: Thousandths
  /** Where it goes, in the order the stops are driven. */
  split: { lineId: string; reference: string; locationName: string; quantity: Thousandths }[]
  /** Every line of it is on the truck as it is now. */
  loaded: boolean
  /** Some line changed after it was loaded. */
  changed: boolean
}

export interface PickGroup {
  /** The category's id; `requests` for things asked for that are not in the catalog, `other` for products without one. */
  key: string
  /** Absent for requests and for products without a category: the screen names those. */
  name?: LocalizedText
  products: PickProduct[]
}

const keyOf = (line: DriveLine) => line.productId ?? `request:${line.name.en.trim().toLowerCase()}|${line.unit?.en.trim().toLowerCase() ?? ''}`

/**
 * Everything to load, one row per product with its total, grouped the way the business lists its
 * catalog, A to Z inside each group in the person's language. Requests come last.
 */
export function pickByProduct(stops: readonly DriveStop[], lang: keyof LocalizedText): PickGroup[] {
  const groups = new Map<string, { group: PickGroup; position: number }>()
  const products = new Map<string, PickProduct>()
  for (const { stop, line } of toLoad(stops)) {
    const groupKey = line.productId === undefined ? 'requests' : (line.category?.id ?? 'other')
    let entry = groups.get(groupKey)
    if (!entry) {
      const position = groupKey === 'requests' ? Number.MAX_SAFE_INTEGER : groupKey === 'other' ? Number.MAX_SAFE_INTEGER - 1 : (line.category?.position ?? 0)
      entry = { group: { key: groupKey, ...(line.category && groupKey !== 'requests' ? { name: line.category.name } : {}), products: [] }, position }
      groups.set(groupKey, entry)
    }
    const key = keyOf(line)
    let product = products.get(key)
    if (!product) {
      product = { key, name: line.name, ...(line.unit ? { unit: line.unit } : {}), total: 0, split: [], loaded: true, changed: false }
      products.set(key, product)
      entry.group.products.push(product)
    }
    product.total += line.quantity
    product.split.push({ lineId: line.id, reference: stop.reference, locationName: stop.location.name, quantity: line.quantity })
    product.loaded &&= isLoaded(line)
    product.changed ||= changedSinceLoaded(line)
  }
  const byName = (a: PickProduct, b: PickProduct) => a.name[lang].localeCompare(b.name[lang], lang, { sensitivity: 'base' })
  return [...groups.values()]
    .sort((a, b) => a.position - b.position || (a.group.name?.[lang] ?? '').localeCompare(b.group.name?.[lang] ?? '', lang))
    .map(({ group }) => ({ ...group, products: group.products.sort(byName) }))
}

export interface PickStop {
  stop: DriveStop
  lines: (DriveLine & { done: boolean; changed: boolean })[]
}

/** Everything to load, stop by stop, the last stop first: what goes in the truck first comes out last. */
export function pickByStop(stops: readonly DriveStop[]): PickStop[] {
  return stopsInOrder(stops.filter((stop) => stop.status !== 'delivered'))
    .reverse()
    .map((stop) => ({
      stop,
      lines: stop.lines.filter((line) => line.quantity > 0).map((line) => ({ ...line, done: isLoaded(line), changed: changedSinceLoaded(line) })),
    }))
    .filter(({ lines }) => lines.length > 0)
}

/** How much is on the truck: rows of the by-product list. */
export function loadProgress(groups: readonly PickGroup[]): { loaded: number; total: number } {
  const all = groups.flatMap((group) => group.products)
  return { loaded: all.filter((product) => product.loaded).length, total: all.length }
}
