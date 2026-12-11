/**
 * A location's favorites, and each person's reminder to order (owner, 2026-12-04). A favorite keeps
 * an order's products and quantities under a name, for everyone who may order at the location; with
 * days it is ready to send on each, and a person still reviews and sends it. A reminder is one
 * person's. The database checks the person may place orders at the location; prices are never kept.
 * Each is a feature the business may turn off (customerFeatures.ts): one that is off is refused here,
 * whoever asks, while turning something off or removing it always works. A favorite's days stay as
 * they are while days are off, so they come back when the business turns them on again.
 */

import * as z from 'zod'

import type { CustomerFeature, CustomerFeatures } from '../core/customerFeatures.ts'
import { beforeCutoff, FAVORITE_LINES_MAX, FAVORITE_NAME_MAX, isClockTime } from '../core/favorites.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { IsoDate, Weekday } from '../core/ordering.ts'
import { parsed } from './chefOrders.ts'

export interface FavoriteStore {
  /** What the location's people may use, when the person may order there. */
  features(locationId: string): Promise<CustomerFeatures | undefined>
  /** A favorite's location and its days as kept, and its business's ordering cutoff; none when it is gone or not the person's to see. */
  favorite(id: string): Promise<{ locationId: string; days: Weekday[]; cutoff: string | null } | undefined>
  /** The business's today where the location is, when the person may order there. */
  today(locationId: string): Promise<IsoDate | undefined>
  /** Of these products, those the business still lists for the location. */
  listed(locationId: string, productIds: string[]): Promise<string[]>
  /** Keeps a new favorite; the same id again changes nothing. Refuses a 21st (`too_many`). */
  save(favorite: { id: string; locationId: string; name: string; lines: { productId: string; quantity: number }[]; fromOrder?: string }): Promise<void>
  /** Its name, days and time. Refuses one removed meanwhile (`stale`). */
  set(id: string, values: { name: string; days: Weekday[]; at: string }): Promise<void>
  /** Its products, replaced whole. Refuses one removed meanwhile (`stale`). */
  setLines(id: string, lines: { productId: string; quantity: number }[]): Promise<void>
  remove(id: string): Promise<void>
  skip(id: string, day: IsoDate): Promise<void>
  /** No days turns it off. */
  setReminder(locationId: string, days: Weekday[], at: string): Promise<void>
  /** Sends on its own, in the person's name, or no longer. On needs days (`invalid`). */
  setAutoSend(id: string, on: boolean): Promise<void>
}

const weekday = z.number().int().min(0).max(6).transform((day) => day as Weekday)
const days = z.array(weekday).max(7).refine((list) => new Set(list).size === list.length)
const at = z.string().refine(isClockTime)
const name = z.string().trim().min(1).max(FAVORITE_NAME_MAX)

const lines = z
  .array(z.object({ productId: z.uuid(), quantity: z.number().int().positive().max(100_000_000) }))
  .min(1)
  .max(FAVORITE_LINES_MAX)
  .refine((list) => new Set(list.map((line) => line.productId)).size === list.length)

const saveInput = z.object({
  id: z.uuid(),
  locationId: z.uuid(),
  name,
  lines,
  /** The order it was starred from, by its number. */
  fromOrder: z.string().min(1).max(20).optional(),
})
const setInput = z.object({ id: z.uuid(), name, days, at })
const linesInput = z.object({ id: z.uuid(), lines })
const idInput = z.object({ id: z.uuid() })
const skipInput = z.object({ id: z.uuid(), locationId: z.uuid() })
const reminderInput = z.object({ locationId: z.uuid(), days, at })
const autoSendInput = z.object({ id: z.uuid(), on: z.boolean() })

/** Refused unless the business lets the location's people use each of these. */
async function mustAllow(store: FavoriteStore, locationId: string, needed: CustomerFeature[]): Promise<void> {
  const features = await store.features(locationId)
  if (!features) throw new RefusedError('not_allowed')
  if (needed.some((feature) => !features[feature])) throw new RefusedError('not_allowed', 'The business has turned this off.')
}

const sameDays = (a: readonly Weekday[], b: readonly Weekday[]) => a.length === b.length && a.every((day) => b.includes(day))

/** Safe to call again: the device makes the id. Products the business no longer lists are left out. */
export async function saveFavorite(store: FavoriteStore, raw: unknown): Promise<{ id: string; kept: number }> {
  const asked = parsed(saveInput, raw)
  await mustAllow(store, asked.locationId, ['favorites'])
  const listed = new Set(await store.listed(asked.locationId, asked.lines.map((line) => line.productId)))
  const kept = asked.lines.filter((line) => listed.has(line.productId))
  if (kept.length === 0) throw new RefusedError('invalid', 'None of its products is listed now.')
  await store.save({ ...asked, lines: kept })
  return { id: asked.id, kept: kept.length }
}

/** Its products and quantities, replaced whole, as the order in hand has them; its name, days and sending stay. Products the business no longer lists are left out. */
export async function setFavoriteLines(store: FavoriteStore, raw: unknown): Promise<{ id: string; kept: number }> {
  const asked = parsed(linesInput, raw)
  const favorite = await store.favorite(asked.id)
  if (!favorite) throw new RefusedError('stale')
  await mustAllow(store, favorite.locationId, ['favorites'])
  const listed = new Set(await store.listed(favorite.locationId, asked.lines.map((line) => line.productId)))
  const kept = asked.lines.filter((line) => listed.has(line.productId))
  if (kept.length === 0) throw new RefusedError('invalid', 'None of its products is listed now.')
  await store.setLines(asked.id, kept)
  return { id: asked.id, kept: kept.length }
}

/** Its name, days and time, whole each time. */
export async function setFavorite(store: FavoriteStore, raw: unknown): Promise<{ id: string }> {
  const { id, ...values } = parsed(setInput, raw)
  const kept = await store.favorite(id)
  if (!kept) throw new RefusedError('stale')
  // Days are a feature of their own: unchanged, they need only favorites.
  await mustAllow(store, kept.locationId, sameDays(kept.days, values.days) ? ['favorites'] : ['schedules'])
  if (values.days.length > 0 && !beforeCutoff(values.at, kept.cutoff)) throw new RefusedError('invalid', 'Pick a time before the ordering cutoff.')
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
  if (asked.days.length > 0) await mustAllow(store, asked.locationId, ['reminders'])
  await store.setReminder(asked.locationId, asked.days, asked.at)
  return asked
}

/**
 * A favorite with days sends on its own, in the name of whoever turns it on, where the business allows
 * it; everyone who orders for the location is told. Turning it off always works, and stops a send of
 * today's already told of.
 */
export async function setFavoriteAutoSend(store: FavoriteStore, raw: unknown): Promise<{ id: string; on: boolean }> {
  const { id, on } = parsed(autoSendInput, raw)
  const kept = await store.favorite(id)
  if (!kept) throw new RefusedError('stale')
  if (on) {
    await mustAllow(store, kept.locationId, ['autoSend'])
    if (kept.days.length === 0) throw new RefusedError('invalid', 'Give it days first.')
  }
  await store.setAutoSend(id, on)
  return { id, on }
}
