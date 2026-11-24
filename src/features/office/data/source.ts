import { inject, type InjectionKey } from 'vue'

import type { DeliveryTimeSetting } from '@core/delivery'
import type { Cents, Thousandths } from '@core/money'
import type { IsoDate } from '@core/ordering'
import type { LineTarget } from '@core/officeLines'
import type { LineEdit } from '@core/orderChanges'

import type { Catalog } from '@/shared/catalogTypes'
import type { OfficeOrder, OfficeSession } from '../model'

export type { LineTarget }

export interface OfficeLineEdit extends LineEdit {
  target: LineTarget
  /** For a product priced here: also save the price as the client's, for later orders. */
  savePriceForClient?: boolean
}

/** A product the office adds to an order: from the catalog, or written in. */
export interface OfficeNewLine {
  product: { kind: 'catalog'; productId: string } | { kind: 'new'; name: string }
  quantity: Thousandths
  /** Only where the product has no price: a new one, or one the business has not priced. */
  unitPrice?: Cents
  /** For a product of the catalog priced here: also save the price as the client's, for later orders. */
  savePriceForClient?: boolean
  /** The line it is sent instead of. */
  substitutes?: LineTarget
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
  /** Confirms a sent order as the office saw it: refused when it changed since, when nothing on it has a price, or while the kitchen asks to cancel it. Safe to call again: a confirmed order stays confirmed. */
  confirmOrder(reference: string, revision: number): Promise<OfficeOrder>
  /** Takes back a confirmation (the notice's Undo). Safe to call again: a sent order stays sent. */
  undoConfirm(reference: string): Promise<OfficeOrder>
  /** Changes one line's quantity, removes it with a reason, or prices it. Refused when the order changed since the office saw it. */
  editLine(reference: string, revision: number, edit: OfficeLineEdit): Promise<OfficeOrder>
  /** Adds a product, on its own or in place of a line, which is kept as a substitution. Refused when the order changed since the office saw it. */
  addLine(reference: string, revision: number, line: OfficeNewLine): Promise<OfficeOrder>
  /** Answers the kitchen's cancel request: cancels the order or keeps it. Refused when the order changed since the office saw it. */
  answerCancel(reference: string, revision: number, cancel: boolean): Promise<OfficeOrder>
  /** Moves an order not yet invoiced to another delivery day. Refused when the order changed since the office saw it, or while the kitchen asks to cancel it. */
  moveDelivery(reference: string, revision: number, day: IsoDate): Promise<OfficeOrder>
  /** The catalog at the prices of the location's client. */
  getCatalog(locationId: string): Promise<Catalog>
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
