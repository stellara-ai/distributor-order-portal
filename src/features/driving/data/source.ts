import { inject, type InjectionKey } from 'vue'

import type { BusinessBrand } from '@/shared/brand'
import type { Person } from '@/shared/person'
import type { IsoDate } from '@core/ordering'
import type { DriveDays, DriveOrder } from '../model'

/** The driver's screens' data. The same reads and the same action an AI agent uses. */
export interface DrivingSource {
  readonly key: string
  /** Who is driving, whether they also work in the office, whether they may invoice, and the business's name and colors for the bar. */
  getSession(): Promise<{ person: Person; brand: BusinessBrand; office: boolean; mayInvoice: boolean }>
  getDays(): Promise<DriveDays>
  /** Every order for the day still to deliver or delivered, as the driver needs it: no prices. */
  getOrders(day: IsoDate): Promise<DriveOrder[]>
  /** Puts order lines on the truck, or takes them off. Safe to repeat. */
  setLoaded(items: string[], loaded: boolean): Promise<void>
  /** Invoices one order as it was read. Safe to repeat. Throws a `RefusedError` when it cannot. */
  invoiceOrder(reference: string, revision: number): Promise<void>
  /** Each product's photo by its id, for the lists. A product without a photo is left out. */
  productPhotos(): Promise<Record<string, string>>
  /** The order the driver chose for the day's stops, as location ids; empty when none was chosen. */
  getStopOrder(day: IsoDate): Promise<string[]>
  setStopOrder(day: IsoDate, locations: string[]): Promise<void>
}

export const drivingSourceKey: InjectionKey<DrivingSource> = Symbol('driving-source')

export function useDrivingSource(): DrivingSource {
  const source = inject(drivingSourceKey)
  if (!source) throw new Error('No driving source was provided above this screen.')
  return source
}
