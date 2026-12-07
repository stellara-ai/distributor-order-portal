/**
 * Correcting an issued invoice (build spec section 8; owner, 2026-12-03). "Correct invoice" sends the
 * invoiced order back to be invoiced, saying why, under the business's correction method: void and
 * replace (voided at once; invoicing it again gives a new number that replaces it) or revise (invoicing
 * it again makes the next revision of the same number); a business that asks each time names the
 * method. The order is then invoiced again as any order is. Voiding may cancel the order in the same
 * step (`cancel`, owner 2026-12-03); an invoiced order is never canceled otherwise. Safe to repeat: the second call changes
 * nothing. The database keeps every version and refuses the rest (`correct_invoice`).
 */

import { correctionReason } from '../core/actionReasons.ts'
import { assertSeen } from '../core/chefChanges.ts'
import { correctInvoiceInput, RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'
import { found, type OfficeOrderStore, refusing } from './officeOrders.ts'

export async function correctInvoice(store: OfficeOrderStore, input: unknown) {
  const { reference, revision, reason: given, method, cancel, other } = parsed(correctInvoiceInput, input)
  const order = await found(store, reference)
  // Asked again (a retry): already back to be invoiced, or already voided and canceled.
  if (order.correcting || (cancel && order.status === 'canceled')) return { reference }
  const { otherRules, language } = await store.business()
  // One of the business's reasons, Other's words, or Other alone where the business allows it.
  const reason = refusing(() => correctionReason({ reason: given, ...(other ? { other } : {}) }, otherRules, language))
  refusing(() => assertSeen(order, revision))
  // A delivered order is final (owner, 2026-12-03).
  if (order.status === 'delivered') throw new RefusedError('closed', 'A delivered order is final.')
  await store.correct(reference, revision, reason, method, cancel)
  return { reference }
}
