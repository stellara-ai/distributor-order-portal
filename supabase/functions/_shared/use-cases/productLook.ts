/**
 * List or pictures (owner, 2026-12-09): how products show for a person on a tablet or computer, kept on
 * the server so it follows them from device to device. Only their own; it changes nothing anyone else sees.
 */

import * as z from 'zod'

import { type ProductLook, productLooks } from '../core/customerFeatures.ts'
import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

export interface ProductLookStore {
  /** Keeps the person's choice on each of their memberships; how many it changed. */
  setProductLook(look: ProductLook): Promise<number>
}

const lookInput = z.object({ look: z.enum(productLooks) })

export async function setProductLook(store: ProductLookStore, raw: unknown): Promise<{ look: ProductLook }> {
  const { look } = parsed(lookInput, raw)
  if ((await store.setProductLook(look)) === 0) throw new RefusedError('not_allowed')
  return { look }
}
