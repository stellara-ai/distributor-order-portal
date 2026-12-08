/**
 * Notifications and events (owner, 2026-12-07; docs/events-plan.md): what the business decides for
 * an event, for its own team and its customers, a client's and a location's own answers over it,
 * and whether everyone at a location is told or only whoever placed the order. Only the business's
 * admins: its own with settings, a client's or a location's with clients; the database checks
 * again. An AI agent asks the same way ("stop emailing Hialeah when an order is delivered").
 */
import * as z from 'zod'

import { type EventChain, eventSettings, type EventValue, type Level, orderEvents, sides } from '../core/events.ts'
import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

/** Whom a level is for: the business's own, a client's, or one location's. */
export interface EventPlace {
  clientId?: string
  locationId?: string
}

/** "Tell everyone at the location": the level's own answer and what it follows. */
export interface TellEveryone {
  own: boolean | null
  inherited: boolean
}

export interface EventLevelView {
  level: Level
  /** The levels from the business down to the one asked, nearest last. */
  chain: EventChain
  everyone: TellEveryone
}

export interface EventSettingsStore {
  /** None when the client or the location is not the business's. */
  read(place: EventPlace): Promise<EventLevelView | undefined>
  save(place: EventPlace, changes: readonly (Omit<EventValue, 'value'> & { value: boolean | null })[]): Promise<void>
  saveEveryone(place: EventPlace, everyone: boolean | null): Promise<void>
}

const id = z.uuid()
const placeInput = z.object({ clientId: id.optional(), locationId: id.optional() }).refine((place) => !(place.clientId && place.locationId), { message: 'one level' })
const change = z.object({ side: z.enum(sides), event: z.enum(orderEvents), setting: z.enum(eventSettings), value: z.boolean().nullable() })
const saveInput = z.object({ place: placeInput, changes: z.array(change).min(1).max(400) })
const everyoneInput = z.object({ place: placeInput, everyone: z.boolean().nullable() })

/** A level's events: its own answers over those of the levels above. */
export async function readEventSettings(store: EventSettingsStore, raw: unknown): Promise<EventLevelView> {
  const place = parsed(placeInput, raw ?? {})
  const found = await store.read(place)
  if (!found) throw new RefusedError('not_allowed')
  return found
}

/** A level's own answers; null follows the level above again. The team's are the business's alone. */
export async function saveEventSettings(store: EventSettingsStore, raw: unknown): Promise<{ saved: number }> {
  const input = parsed(saveInput, raw)
  const below = Boolean(input.place.clientId || input.place.locationId)
  if (input.changes.some((item) => (below && item.side === 'team') || (item.setting === 'who' && item.side === 'team') || ((item.setting === 'office' || item.setting === 'drivers') && item.side === 'customers'))) throw new RefusedError('invalid')
  await store.save(input.place, input.changes)
  return { saved: input.changes.length }
}

/** Whether everyone at a location is told of its orders, or only whoever placed each; null follows the level above. */
export async function saveTellEveryone(store: EventSettingsStore, raw: unknown): Promise<{ everyone: boolean | null }> {
  const input = parsed(everyoneInput, raw)
  if (input.everyone === null && !input.place.clientId && !input.place.locationId) throw new RefusedError('invalid')
  await store.saveEveryone(input.place, input.everyone)
  return { everyone: input.everyone }
}
