/**
 * Correcting an issued invoice (build spec section 8; owner, 2026-12-03). "Correct invoice" sends the
 * invoiced order back to be invoiced, saying why, under the business's correction method: void and
 * replace (voided at once; invoicing it again gives a new number that replaces it) or revise (invoicing
 * it again makes the next revision of the same number); a business that asks each time names the
 * method. The order is then invoiced again as any order is. Safe to repeat: the second call changes
 * nothing. The database keeps every version and refuses the rest (`correct_invoice`).
 */

import { assertSeen } from '../core/chefChanges.ts'
import { correctInvoiceInput } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'
import { found, type OfficeOrderStore, refusing } from './officeOrders.ts'

export async function correctInvoice(store: OfficeOrderStore, input: unknown) {
  const { reference, revision, reason, method } = parsed(correctInvoiceInput, input)
  const order = await found(store, reference)
  if (order.correcting) return { reference }
  refusing(() => assertSeen(order, revision))
  await store.correct(reference, revision, reason, method)
  return { reference }
}
