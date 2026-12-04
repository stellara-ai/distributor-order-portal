/**
 * A location's favorites, and each person's reminder to order (owner, 2026-12-04). A favorite keeps
 * an order's products and quantities under a name, for everyone who may order at the location; with
 * days it is ready to send on each, and a person still reviews and sends it. A reminder is one
 * person's. The database checks the person may place orders at the location; prices are never kept.
 */

import * as z from 'zod'

import { FAVORITE_LINES_MAX, FAVORITE_NAME_MAX, isClockTime } from '../core/favorites.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { IsoDate, Weekday } from '../core/ordering.ts'
import { parsed } from './chefOrders.ts'

export interface FavoriteStore {
  /** The business's today where the location is, when the person may order there. */
  today(locationId: string): Promise<IsoDate | undefined>
  /** Of these products, those the business still lists for the location. */
  listed(locationId: string, productIds: string[]): Promise<string[]>
  /** Keeps a new favorite; the same id again changes nothing. Refuses a 21st (`too_many`). */
  save(favorite: { id: string; locationId: string; name: string; lines: { productId: string; quantity: number }[]; fromOrder?: string }): Promise<void>
  /** Its name, days and time. Refuses one removed meanwhile (`stale`). */
  set(id: string, values: { name: string; days: Weekday[]; at: string }): Promise<void>
  remove(id: string): Promise<void>
  skip(id: string, day: IsoDate): Promise<void>
  /** No days turns it off. */
  setReminder(locationId: string, days: Weekday[], at: string): Promise<void>
}

const weekday = z.number().int().min(0).max(6).transform((day) => day as Weekday)
const days = z.array(weekday).max(7).refine((list) => new Set(list).size === list.length)
const at = z.string().refine(isClockTime)
const name = z.string().trim().min(1).max(FAVORITE_NAME_MAX)

const saveInput = z.object({
  id: z.uuid(),
  locationId: z.uuid(),
  name,
  lines: z
    .array(z.object({ productId: z.uuid(), quantity: z.number().int().positive().max(100_000_000) }))
    .min(1)
    .max(FAVORITE_LINES_MAX)
    .refine((lines) => new Set(lines.map((line) => line.productId)).size === lines.length),
  /** The order it was starred from, by its number. */
  fromOrder: z.string().min(1).max(20).optional(),
})
const setInput = z.object({ id: z.uuid(), name, days, at })
const idInput = z.object({ id: z.uuid() })
const skipInput = z.object({ id: z.uuid(), locationId: z.uuid() })
const reminderInput = z.object({ locationId: z.uuid(), days, at })

/** Safe to call again: the device makes the id. Products the business no longer lists are left out. */
export async function saveFavorite(store: FavoriteStore, raw: unknown): Promise<{ id: string; kept: number }> {
  const asked = parsed(saveInput, raw)
  const listed = new Set(await store.listed(asked.locationId, asked.lines.map((line) => line.productId)))
  const lines = asked.lines.filter((line) => listed.has(line.productId))
  if (lines.length === 0) throw new RefusedError('invalid', 'None of its products is listed now.')
  await store.save({ ...asked, lines })
  return { id: asked.id, kept: lines.length }
}

/** Its name, days and time, whole each time. */
export async function setFavorite(store: FavoriteStore, raw: unknown): Promise<{ id: string }> {
  const { id, ...values } = parsed(setInput, raw)
  await store.set(id, values)
  return { id }
}

export async function removeFavorite(store: FavoriteStore, raw: unknown): Promise<{ id: string }> {
  const { id } = parsed(idInput, raw)
  await store.remove(id)
  return { id }
}

/** "Not today": set aside for the business's today, not the device's. */
export async function skipFavorite(store: FavoriteStore, raw: unknown): Promise<{ id: string; day: IsoDate }> {
  const { id, locationId } = parsed(skipInput, raw)
  const today = await store.today(locationId)
  if (!today) throw new RefusedError('not_allowed')
  await store.skip(id, today)
  return { id, day: today }
}

/** The person's reminder at a location; no days turns it off. */
export async function setReminder(store: FavoriteStore, raw: unknown): Promise<{ locationId: string; days: Weekday[]; at: string }> {
  const asked = parsed(reminderInput, raw)
  await store.setReminder(asked.locationId, asked.days, asked.at)
  return asked
}
