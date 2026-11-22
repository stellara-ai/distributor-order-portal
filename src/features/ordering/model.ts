import type { Cents, Thousandths } from '@core/money'
import type { IsoDate, Weekday } from '@core/ordering'
import type { LineChange } from '@core/orderChanges'
import type { OrderStatus } from '@core/orderStatus'

import type { BusinessBrand } from '@/app/brand'

/** Text the business enters in both languages: product, unit and category names. */
export interface LocalizedText {
  en: string
  es: string
}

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

export interface Location {
  id: string
  name: string
  clientName: string
}

/** What the signed-in user may order for, and the business's delivery settings. */
export interface OrderingSession {
  /** The business's colours and logo. None until the business sets them: the screens then show Stellara's defaults. */
  brand?: BusinessBrand
  locations: Location[]
  deliveryWeekdays: Weekday[]
  /** Today in the business's time zone. */
  today: IsoDate
}

export interface Catalog {
  /** In the order the business lists them. */
  categories: Category[]
  products: Product[]
}

/** A product this location orders, with the quantity of its most recent order. */
export interface UsualLine {
  productId: string
  lastQuantity: Thousandths
}

export type { OrderStatus }

export interface PastOrderLine {
  productId: string
  name: LocalizedText
  unit: LocalizedText
  unitPrice: Cents | null
  quantity: Thousandths
  /** Set when the office changed the quantity or removed the line. */
  change?: LineChange
}

/**
 * Something asked for that is not in the catalog: a note to the office. The chef
 * never prices it; the office may, for that order only.
 */
export interface OfficeRequest {
  id: string
  text: string
  quantity: Thousandths
  unitPrice?: Cents | null
  change?: LineChange
}

/** Who sent an order: a user of the client, with what the office needs to reach them. */
export interface OrderPerson {
  name: string
  email: string
  /** Optional; the office enters it when it invites the person. */
  phone?: string
}

export interface PastOrder {
  reference: string
  locationId: string
  placedBy: OrderPerson
  /** When it was sent, as an ISO timestamp. */
  sentAt: string
  deliveryDate: IsoDate
  status: OrderStatus
  /** When it was delivered, as an ISO timestamp: marked by the driver or the office, or the invoice signed. Only on a delivered order. */
  deliveredAt?: string
  lines: PastOrderLine[]
  requests: OfficeRequest[]
  note: string
}

export interface OrderSubmission {
  /** The same key on every attempt to send one draft, so a retry never makes a second order. */
  submitKey: string
  locationId: string
  deliveryDate: IsoDate
  note: string
  lines: { productId: string; quantity: Thousandths }[]
  requests: OfficeRequest[]
}
