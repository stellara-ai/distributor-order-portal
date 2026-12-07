import { cancelAsked } from '@core/cancelRequest'
import { howToReach } from '@core/contacts'
import type { IsoDate } from '@core/ordering'
import { signatureAhead } from '@core/signing'

import type { OfficeOrder } from '../../model'

/** The tools of an open order, besides its next step (that is the action bar's). */
export type OrderToolKey = 'invoice' | 'sign' | 'call' | 'email' | 'print' | 'unsigned' | 'pay' | 'credit' | 'void' | 'cancel'

/**
 * Their places in the Actions sheet, the same on every order (owner, 2026-12-04): Print, Sign,
 * Delivered, Call, Email, Record payment, Credit memo; then Void or Cancel, which cannot be undone, last and apart.
 * Viewing the invoice is the bar's lead, in its own place.
 */
export const orderToolPriority: Record<OrderToolKey, number> = { invoice: 1, print: 2, sign: 3, unsigned: 4, call: 5, email: 6, pay: 7, credit: 8, void: 9, cancel: 10 }

export interface OrderToolContext {
  today: IsoDate | undefined
  /** Its invoice is issued and can be opened. */
  invoiceReady: boolean
  /** The person may void its invoice. */
  mayVoid: boolean
  /** The person may change orders. */
  mayEdit: boolean
  /** The person keeps payments. */
  mayPay?: boolean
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
 * Every tool the open order has now: view and print its invoice once issued, and sign it while nobody has; call or email whoever sent it
 * (or its location) whenever there is a number or an address to reach, on any order (owner, 2026-12-04); mark it delivered while it waits, under the signature given or without one;
 * record a payment against its invoice while it owes; credit part of its invoice once delivered (before, the invoice is corrected instead); and its last action.
 */
export function orderTools(order: OfficeOrder, context: OrderToolContext): OrderToolKey[] {
  const tools: OrderToolKey[] = []
  if (context.invoiceReady) tools.push('invoice')
  if (context.invoiceReady && order.signable && !signatureAhead(order)) tools.push('sign')
  if (context.invoiceReady) tools.push('print')
  const reach = howToReach(order.placedBy, order.location)
  if (reach.phone) tools.push('call')
  if (reach.email) tools.push('email')
  if (context.invoiceReady && order.signable) tools.push('unsigned')
  // Money received against its invoice, while it still owes some.
  if (context.mayPay && order.payment && order.payment.owedCents > 0) tools.push('pay')
  // Part of a delivered invoice credited back, paid or not.
  if (context.mayPay && order.payment && order.status === 'delivered') tools.push('credit')
  // Its invoice is voided only once it can be read.
  const end = endActionOf(order, { mayEdit: context.mayEdit, mayVoid: context.mayVoid && context.invoiceReady })
  if (end) tools.push(end)
  return tools
}
