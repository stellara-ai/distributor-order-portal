import { inject, type InjectionKey } from 'vue'

import type { Catalog, OrderingSession, OrderSubmission, PastOrder, UsualLine } from '../model'

/**
 * Everything the ordering screens read and the one write they make. The screens
 * never know where the data comes from: the prototype supplies invented data, and
 * the Supabase adapter (task 1.17 onward) will read through row-level security and
 * send through the `submitOrder` use case.
 */
export interface OrderingSource {
  /** Part of every query key, so data from two sources never mixes in the cache. */
  readonly key: string
  getSession(): Promise<OrderingSession>
  getCatalog(locationId: string): Promise<Catalog>
  getUsual(locationId: string): Promise<UsualLine[]>
  getHistory(locationId: string): Promise<PastOrder[]>
  /** Safe to call again with the same submit key: it returns the order already made. */
  submitOrder(submission: OrderSubmission): Promise<PastOrder>
  /** Whether a send reached the office: the order made for that submit key, or null when none was. */
  findSubmitted(submitKey: string): Promise<PastOrder | null>
}

export const orderingSourceKey: InjectionKey<OrderingSource> = Symbol('ordering-source')

export function useOrderingSource(): OrderingSource {
  const source = inject(orderingSourceKey)
  if (!source) throw new Error('No ordering source was provided above this screen.')
  return source
}
