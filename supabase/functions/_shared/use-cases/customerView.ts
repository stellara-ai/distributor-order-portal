/**
 * See as a customer (owner, 2026-12-06): someone in the office opens the ordering screen as one of a
 * customer's locations sees it, to check what its people see, without placing anything in their name.
 * It is view only: the office holds no ordering permission, so every change is refused as always.
 * Each view is recorded in the business's audit log, with who and which location. From a location's
 * page in Clientes, or by an AI agent ("show me what Main Kitchen sees").
 */

import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

export interface CustomerView {
  locationId: string
  locationName: string
  clientId: string
  clientName: string
}

export interface CustomerViewStore {
  /** The location as its people see it, recorded; none unless the person may open the office and it is their business's. */
  startView(locationId: string): Promise<CustomerView | undefined>
}

export async function seeAsCustomer(store: CustomerViewStore, raw: unknown): Promise<CustomerView> {
  const { locationId } = parsed(z.object({ locationId: z.uuid() }), raw)
  const view = await store.startView(locationId)
  if (!view) throw new RefusedError('not_allowed')
  return view
}
