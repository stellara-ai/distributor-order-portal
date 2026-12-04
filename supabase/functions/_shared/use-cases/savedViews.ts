/**
 * Saved views: a search of the office's orders kept under a name, the person's own, or shared with
 * the office. Shown as pills after the four built-in views, which are not saved views and cannot be
 * changed. Only the search as the page's address holds it is kept, read and written back through
 * the search's own rules, so a view never carries anything else. The database checks the person
 * may open the office and that a view is theirs to change.
 */

import * as z from 'zod'

import { queryOf, searchFrom } from '../core/orderSearch.ts'
import { parsed } from './chefOrders.ts'

export interface SavedView {
  id: string
  name: string
  /** The search, as the page's address holds it. */
  search: Record<string, string>
  shared: boolean
}

export interface SavedViewStore {
  /** Keeps a view, new or changed; the database refuses a name the person already uses, a 31st view, or another person's view. */
  save(view: SavedView): Promise<void>
  /** Takes away one of the person's own views; one already gone is not an error. */
  remove(id: string): Promise<void>
}

const saveInput = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(40),
  search: z.record(z.string().max(20), z.string().max(200)),
  shared: z.boolean(),
})
const removeInput = z.object({ id: z.uuid() })

/** Safe to call again: the device makes the id, so a retry keeps one view. */
export async function saveView(store: SavedViewStore, raw: unknown): Promise<SavedView> {
  const asked = parsed(saveInput, raw)
  const view: SavedView = { ...asked, search: queryOf(searchFrom(asked.search)) }
  await store.save(view)
  return view
}

export async function removeView(store: SavedViewStore, raw: unknown): Promise<{ id: string }> {
  const { id } = parsed(removeInput, raw)
  await store.remove(id)
  return { id }
}
