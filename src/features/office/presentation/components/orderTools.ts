import { cancelAsked } from '@core/cancelRequest'
import { howToReach } from '@core/contacts'
import { canMoveDelivery } from '@core/deliveryMove'
import type { IsoDate } from '@core/ordering'

import type { OfficeOrder } from '../../model'
import { isLate } from './inbox'

/** The tools of an open order, besides its next step (that is the action bar's). */
export type OrderToolKey = 'invoice' | 'sign' | 'contact' | 'day' | 'print' | 'unsigned' | 'void' | 'cancel'

/**
 * Their order in a bar: the most used first. Viewing the invoice and signing it come before printing,
 * which is mostly done in batches; Void and Cancel cannot be undone, so they are always under More.
 */
export const orderToolPriority: Record<OrderToolKey, number> = { invoice: 1, sign: 2, contact: 3, day: 4, print: 5, unsigned: 6, void: 7, cancel: 8 }

export interface OrderToolContext {
  today: IsoDate | undefined
  /** Its invoice is issued and can be opened. */
  invoiceReady: boolean
  /** The person may void its invoice. */
  mayVoid: boolean
  /** The person may change orders. */
  mayEdit: boolean
}

/**
 * The order's one last action, never two: Void invoice once invoiced, Cancel order before (the
 * business's own cancel; one the customer asked for is answered in the action bar instead). None
 * during the time to undo, and none once delivered or canceled: a delivered order is final (owner, 2026-12-03).
 */
export function endActionOf(order: OfficeOrder, context: Pick<OrderToolContext, 'mayVoid' | 'mayEdit'>): 'void' | 'cancel' | undefined {
  if (order.status === 'canceled' || order.status === 'delivered') return undefined
  if (order.invoiced) return order.correcting === undefined && context.mayVoid ? 'void' : undefined
  if (order.status === 'confirmed' || !context.mayEdit || cancelAsked(order)) return undefined
  return 'cancel'
}

/**
 * Every tool the open order has now: view and print its invoice once issued, and sign it while it waits for a signature; call or email whoever sent it
 * while it is late; change its delivery day until it is invoiced; mark it delivered without a
 * signature while its invoice waits to be signed; and its last action.
 */
export function orderTools(order: OfficeOrder, context: OrderToolContext): OrderToolKey[] {
  const tools: OrderToolKey[] = []
  if (context.invoiceReady) tools.push('invoice')
  if (context.invoiceReady && order.signable) tools.push('sign')
  if (context.invoiceReady) tools.push('print')
  const reach = howToReach(order.placedBy, order.location)
  if (isLate(order, context.today) && canMoveDelivery(order) && (reach.phone || reach.email)) tools.push('contact')
  if (context.today !== undefined && context.mayEdit && canMoveDelivery(order)) tools.push('day')
  if (context.invoiceReady && order.signable) tools.push('unsigned')
  // Its invoice is voided only once it can be read.
  const end = endActionOf(order, { mayEdit: context.mayEdit, mayVoid: context.mayVoid && context.invoiceReady })
  if (end) tools.push(end)
  return tools
}
