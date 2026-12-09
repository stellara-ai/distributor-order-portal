import type { HistoryRecord } from '@/shared/orderHistory'
import { inject, type InjectionKey } from 'vue'

import type { ProductLook } from '@core/customerFeatures'
import type { LocationMoney } from '@core/payments'

import type { CancelAsk, Catalog, OrderChange, OrderingSession, OrderSubmission, PastOrder, UsualLine } from '../model'
import type { CustomerExport } from './customerExport'
import type { FavoritesSource } from './favorites'

/**
 * Everything the ordering screens read and the writes they make. The screens
 * never know where the data comes from: the prototype supplies invented data, and
 * the Supabase adapter (task 1.17 onward) will read through row-level security and
 * send through the `submitOrder` and `changeOrder` use cases.
 */
export interface OrderingSource extends FavoritesSource {
  /** Part of every query key, so data from two sources never mixes in the cache. */
  readonly key: string
  getSession(): Promise<OrderingSession>
  /** The person's list or pictures, kept with them. */
  setProductLook(look: ProductLook): Promise<void>
  getCatalog(locationId: string): Promise<Catalog>
  getUsual(locationId: string): Promise<UsualLine[]>
  getHistory(locationId: string): Promise<PastOrder[]>
  /** Which of this person's locations an order is for, by its number; null when it is none of theirs. */
  locationOfOrder(reference: string): Promise<string | null>
  /** A link to a signature, good for a while. */
  signatureLink(path: string): Promise<string>
  /** The order's recorded steps as this person may read them; null where none are kept (the prototype). */
  orderHistory(locationId: string, reference: string): Promise<HistoryRecord[] | null>
  /** What the location owes and where each invoice stands; null unless the business lets its people see it. */
  locationMoney(locationId: string): Promise<LocationMoney | null>
  /** A link to an invoice's PDF, good for a while. */
  invoiceLink(path: string): Promise<string>
  /** Saves the orders shown, their invoices, or the invoices' PDFs as a file. Gives how many it holds (none: nothing saved). */
  exportForCustomer(request: CustomerExport): Promise<number>
  /** Safe to call again with the same submit key: it returns the order already made. */
  submitOrder(submission: OrderSubmission): Promise<PastOrder>
  /**
   * Changes a sent order, until the office confirms it. Safe to call again with the same
   * submit key. Refused once confirmed, or when the order changed since it was seen.
   */
  changeOrder(change: OrderChange): Promise<PastOrder>
  /** Asks the office to cancel a sent order, or takes that back. Safe to repeat. Refused once the office invoiced or answered. */
  askToCancel(ask: CancelAsk): Promise<PastOrder>
  /** Whether a send reached the office: the order made or changed with that submit key, or null when none was. */
  findSubmitted(submitKey: string): Promise<PastOrder | null>
}

export const orderingSourceKey: InjectionKey<OrderingSource> = Symbol('ordering-source')

export function useOrderingSource(): OrderingSource {
  const source = inject(orderingSourceKey)
  if (!source) throw new Error('No ordering source was provided above this screen.')
  return source
}
