import type { DeliveryTimeChoice, DeliveryTimeSetting } from '@core/delivery'
import type { Cents, Thousandths } from '@core/money'
import type { IsoDate, Weekday } from '@core/ordering'
import type { OrderStatus } from '@core/orderStatus'

import type { BusinessBrand } from '@/shared/brand'
import type { LocalizedText, Location, OfficeRequest } from '@/shared/orderTypes'

export type { LocalizedText, Location, OfficeRequest, OrderPerson, PastOrder, PastOrderLine } from '@/shared/orderTypes'

export interface Category {
  id: string
  name: LocalizedText
}

export interface Product {
  id: string
  name: LocalizedText
  /** How it is sold, such as "Case · 24 ct". */
  unit: LocalizedText
  categoryId: string
  /** This client's price. Null when the business has not priced it yet. */
  unitPrice: Cents | null
  /** A photo the business uploaded. Optional: the name and unit identify the product. */
  photo?: string
}

/** What the signed-in user may order for, and the business's delivery settings. */
export interface OrderingSession {
  /** The business's colours and logo. None until the business sets them: the screens then show Stellara's defaults. */
  brand?: BusinessBrand
  locations: Location[]
  deliveryWeekdays: Weekday[]
  /** The times the office lets a chef ask for. */
  deliveryTimes: DeliveryTimeSetting
  /** Today in the business's time zone. */
  today: IsoDate
}

export interface Catalog {
  /** In the order the business lists them. */
  categories: Category[]
  products: Product[]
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
