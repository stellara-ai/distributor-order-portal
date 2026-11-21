import type { IsoDate } from '@core/ordering'

import type { BusinessBrand } from '@/app/brand'
import type { Location, PastOrder } from '@/features/ordering/model'

/** An order as the office sees it: with the location and client it came from. */
export interface OfficeOrder extends PastOrder {
  location: Location
}

/** What the office screens need about the signed-in business. */
export interface OfficeSession {
  brand?: BusinessBrand
  /** Today in the business's time zone. */
  today: IsoDate
}
