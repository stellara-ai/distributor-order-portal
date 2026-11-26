/**
 * The driver's actions: putting order lines on the truck, or taking them off. The screen's
 * pick list and an AI agent ("I loaded the tomatoes") call the same one. Only the business's
 * own people may, which the database checks again.
 */

import * as z from 'zod'

import { parsed } from './chefOrders.ts'

export interface DriverStore {
  /** Marks the lines loaded with their quantity now, or takes the mark off. Gives how many changed. */
  setLoaded(items: string[], loaded: boolean): Promise<number>
}

const loadInput = z.object({
  items: z.array(z.uuid()).min(1).max(1000),
  loaded: z.boolean(),
})

/** Safe to repeat: a line already as asked stays as it is. */
export async function setLoaded(store: DriverStore, input: unknown): Promise<{ changed: number }> {
  const { items, loaded } = parsed(loadInput, input)
  return { changed: await store.setLoaded([...new Set(items)], loaded) }
}
