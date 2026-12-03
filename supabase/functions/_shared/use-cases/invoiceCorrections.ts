/**
 * Correcting an issued invoice (build spec section 8). "Correct invoice" opens the invoiced order again,
 * saying why, under the business's correction method: void and replace (voided at once, a new number at
 * reissue) or revise (the next revision under the same number at reissue); a business that asks each
 * time names the method. While it is open the office changes its lines as before; "Reissue" issues the
 * corrected invoice. Both are safe to repeat: the second call changes nothing. The database keeps every
 * version and refuses the rest (`correct_invoice`, `reissue_invoice`).
 */

import { assertSeen } from '../core/chefChanges.ts'
import { assertInvoiceable } from '../core/invoicing.ts'
import { correctInvoiceInput, reissueInput } from '../core/orderInput.ts'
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

export async function reissueInvoice(store: OfficeOrderStore, input: unknown) {
  const { reference, revision } = parsed(reissueInput, input)
  const order = await found(store, reference)
  if (!order.correcting) return { reference }
  refusing(() => {
    assertSeen(order, revision)
    assertInvoiceable(order)
  })
  await store.reissue(reference, revision)
  return { reference }
}
