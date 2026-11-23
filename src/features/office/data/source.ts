import { inject, type InjectionKey } from 'vue'

import type { DeliveryTimeSetting } from '@core/delivery'
import type { LineEdit } from '@core/orderChanges'

import type { OfficeOrder, OfficeSession } from '../model'

/** Which line of an order: a catalog product or a request. */
export type LineTarget = { kind: 'product'; productId: string } | { kind: 'request'; requestId: string }

export interface OfficeLineEdit extends LineEdit {
  target: LineTarget
  /** For a product priced here: also save the price as the client's, for later orders. */
  savePriceForClient?: boolean
}

/**
 * Everything the office's order screens read, and the changes they make.
 * The prototype supplies invented orders shared with the ordering prototype; the
 * Supabase adapter (task 1.17 onward) will read through row-level security and
 * confirm and change lines through the use cases.
 */
export interface OfficeSource {
  /** Part of every query key, so data from two sources never mixes in the cache. */
  readonly key: string
  getSession(): Promise<OfficeSession>
  /** Every order of the business's clients, newest first. */
  listOrders(): Promise<OfficeOrder[]>
  /** Confirms a sent order as the office saw it: refused when it changed since. Safe to call again: a confirmed order stays confirmed. */
  confirmOrder(reference: string, revision: number): Promise<OfficeOrder>
  /** Takes back a confirmation (the notice's Undo). Safe to call again: a sent order stays sent. */
  undoConfirm(reference: string): Promise<OfficeOrder>
  /** Changes one line's quantity, removes it with a reason, or prices it. Refused when the order changed since the office saw it. */
  editLine(reference: string, revision: number, edit: OfficeLineEdit): Promise<OfficeOrder>
  /** The times chefs may ask for. One setting for the whole business. */
  getDeliveryTimes(): Promise<DeliveryTimeSetting>
  /** Replaces the setting, whole. Orders already sent keep the time they asked for. */
  saveDeliveryTimes(setting: DeliveryTimeSetting): Promise<DeliveryTimeSetting>
}

export const officeSourceKey: InjectionKey<OfficeSource> = Symbol('office-source')

export function useOfficeSource(): OfficeSource {
  const source = inject(officeSourceKey)
  if (!source) throw new Error('No office source was provided above this screen.')
  return source
}
