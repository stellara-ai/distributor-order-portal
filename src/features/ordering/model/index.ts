import type { DeliveryTimeChoice, DeliveryTimeSetting } from '@core/delivery'
import type { Cents, Thousandths } from '@core/money'
import type { IsoDate, Weekday } from '@core/ordering'
import type { OrderStatus } from '@core/orderStatus'
import type { SendReason, SendStatus } from '@core/scheduledSends'

import type { BusinessBrand } from '@/shared/brand'
import type { CustomerFeatures, ProductLook } from '@core/customerFeatures'
import type { Person } from '@/shared/person'
import type { Product } from '@/shared/catalogTypes'
import type { Location, OfficeRequest } from '@/shared/orderTypes'

export type { Catalog, Category, Product } from '@/shared/catalogTypes'
export type { LocalizedText, Location, OfficeRequest, OrderPerson, PastOrder, PastOrderLine } from '@/shared/orderTypes'

/** What a person may do at one location: send orders there, and change or cancel them. */
export interface LocationMay {
  place: boolean
  change: boolean
}

/** What the signed-in user may order for, and the business's delivery settings. */
export interface OrderingSession {
  /** The business's colors and logo. None until the business sets them: the screens then show Stellara's defaults. */
  brand?: BusinessBrand
  person: Person
  locations: Location[]
  /**
   * What the person may do at each location, from their role there: a location missing here allows
   * everything (the demo). The server checks every send and change again.
   */
  mayAt?: Record<string, LocationMay>
  deliveryWeekdays: Weekday[]
  /** The times the office lets a chef ask for. */
  deliveryTimes: DeliveryTimeSetting
  /** Today in the business's time zone. */
  today: IsoDate
  /** The ordering cutoff ("HH:MM"), or none: a favorite's time is before it. */
  cutoff: string | null
  /** What the business lets this client's people use beyond placing an order. */
  features: CustomerFeatures
  /** List or pictures, kept with the person so it follows them to another device. */
  productLook: ProductLook
  /**
   * What of the office's work each location's people see, by location (owner, 2026-12-12): its product changes (the
   * marks on lines and the list's "changed" note), its day changes, and its answer to a cancel request. A location missing
   * here sees them all (the demo).
   */
  officeShown?: Record<string, OfficeShown>
}

/** Whether a location's people see the office's product changes, day changes and kept orders. */
export interface OfficeShown {
  products: boolean
  day: boolean
  kept: boolean
}

/** A product this location orders, with the quantity it orders most often. */
export interface UsualLine {
  productId: string
  usualQuantity: Thousandths
}

export type { OrderStatus }

export interface OrderSubmission {
  /** The same key on every attempt to send one draft, so a retry never makes a second order. */
  submitKey: string
  locationId: string
  deliveryDate: IsoDate
  /** Null for any time. The server keeps the hours, and refuses a time the office does not offer. */
  deliveryTime: DeliveryTimeChoice | null
  note: string
  lines: { productId: string; quantity: Thousandths }[]
  requests: OfficeRequest[]
  /** The favorite it was filled from, so its card can say when it was last ordered. */
  favoriteId?: string
}

/** Asking to cancel a sent order, or taking that back. */
export interface CancelAsk {
  locationId: string
  reference: string
  /** True to ask; false to take it back. */
  cancel: boolean
}

/** A change to an order already sent: the order as the chef now wants it, whole. */
export interface OrderChange extends OrderSubmission {
  reference: string
  /** The order's revision as the chef last saw it: the server refuses a change made from an older one. */
  revision: number
}

/**
 * What is known about the last press of Send for the location in view.
 *
 * - `sending`: the request is in the air.
 * - `checking`: asking the office whether it arrived.
 * - `waiting`: no connection, so it cannot be asked yet.
 * - `checkFailed`: the question itself failed; the person can ask again.
 */
export type SendState = 'idle' | 'sending' | 'checking' | 'waiting' | 'checkFailed'

/** The order being prepared or changed, as the bar and the panel beside the list show it. */
export interface OrderInHand {
  /** False until today's prices have arrived; no total is shown until then. */
  ready: boolean
  empty: boolean
  /** A new order with something on it, not being sent: it can be emptied. */
  clearable: boolean
  lines: { product: Product; quantity: Thousandths }[]
  /** Requests with a quantity. */
  requests: OfficeRequest[]
  summary: { productCount: number; total: Cents; unpricedCount: number }
  /** The sent order being changed, by its number. */
  changing?: string
  /** The products and requests that one tap may take out: none while held, nor a line the office changed. */
  removable: string[]
  /** What Undo can still put back (a line taken out, the order a favorite replaced), as its notice says it. */
  removed?: string
  /** What the favorite button offers for a new order with products (FavoriteChoice). */
  favorite?: FavoriteChoice
  /** The favorite it was filled from, by name, while it still exists: the order is titled with it (owner, 2026-12-12). */
  fromFavorite?: string
  /** When that favorite last went out, said in a banner above its name (owner, 2026-12-12): today, a warning; earlier this week, information. */
  wentOut?: { tone: 'warning' | 'info'; text: string }
  /** How that favorite goes, where it has days: Auto-order or Scheduled, when it next goes and on which days, in words. */
  fromSchedule?: { kind: 'auto' | 'scheduled'; next?: string; repeat: string }
  /** The business offers favorites: the empty order says it can start from one. */
  favoritesOn?: boolean
  /** The business shows product photos: each line has its own beside its name. */
  showPhotos?: boolean
}

/**
 * A new order with products can be kept as a favorite (`can`, then `saved` once these very quantities
 * were). Filled from a favorite and changed since, it offers to update that one (`update`, then
 * `updated`; `updateFailed` when the update did not go through); unchanged, there is nothing to offer.
 */
export type FavoriteChoice = 'can' | 'saved' | 'update' | 'updated' | 'updateFailed'

/** One day a favorite was set to send on its own: told, held and asking, sent, or not sent and why. */
export interface SendRecord {
  id: string
  favoriteId: string | null
  favoriteName: string
  day: string
  deliveryDate: string | null
  status: SendStatus
  reason: SendReason | null
  /** The order it made. */
  reference: string | null
  /** The order already there for that day, when that is why it held. */
  existing: string | null
  setBy: string
  /** Who was told or asked, and how. */
  asked: { name: string; channels: string[] }[]
  answeredBy: string | null
  answeredAt: string | null
}
