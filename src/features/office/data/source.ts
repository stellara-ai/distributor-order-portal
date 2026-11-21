import { inject, type InjectionKey } from 'vue'

import type { OfficeOrder, OfficeSession } from '../model'

/**
 * Everything the office's order screens read, and the one change they make.
 * The prototype supplies invented orders shared with the ordering prototype; the
 * Supabase adapter (task 1.17 onward) will read through row-level security and
 * confirm through the `confirmOrder` use case.
 */
export interface OfficeSource {
  /** Part of every query key, so data from two sources never mixes in the cache. */
  readonly key: string
  getSession(): Promise<OfficeSession>
  /** Every order of the business's clients, newest first. */
  listOrders(): Promise<OfficeOrder[]>
  /** Confirms a sent order. Safe to call again: a confirmed order stays confirmed. */
  confirmOrder(reference: string): Promise<OfficeOrder>
}

export const officeSourceKey: InjectionKey<OfficeSource> = Symbol('office-source')

export function useOfficeSource(): OfficeSource {
  const source = inject(officeSourceKey)
  if (!source) throw new Error('No office source was provided above this screen.')
  return source
}
