/**
 * The events' settings in Supabase: read with the office person's own rights, saved with the
 * server's key for that person, whose permission the database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { type EventChain, eventSettings, type EventValue, type Level, orderEvents, sides } from '../core/events.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { EventPlace, EventSettingsStore } from '../use-cases/eventSettings.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))
const valueRows = z.array(
  z.object({ client_id: z.string().nullable(), location_id: z.string().nullable(), side: z.enum(sides), event: z.enum(orderEvents), setting: z.enum(eventSettings), value: z.boolean() }),
)
const everyoneRow = z.object({ client_notify_everyone: z.boolean().nullable() }).nullable()

export function createEventSettingsStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): EventSettingsStore {
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const everyoneOf = async (table: 'businesses' | 'clients' | 'locations', id: string, businessId: string) =>
    rowsOf('who is told', everyoneRow, await asPerson.from(table).select('client_notify_everyone').eq(table === 'businesses' ? 'id' : 'business_id', table === 'businesses' ? id : businessId).eq('id', id).maybeSingle())

  return {
    async read(place) {
      const businessId = await business()
      let clientId = place.clientId
      if (place.locationId) {
        const found = rowsOf('the location', z.object({ client_id: z.string() }).nullable(), await asPerson.from('locations').select('client_id').eq('business_id', businessId).eq('id', place.locationId).maybeSingle())
        if (!found) return undefined
        clientId = found.client_id
      }
      const [usual, client, location] = await Promise.all([
        everyoneOf('businesses', businessId, businessId),
        clientId ? everyoneOf('clients', clientId, businessId) : Promise.resolve(null),
        place.locationId ? everyoneOf('locations', place.locationId, businessId) : Promise.resolve(null),
      ])
      if (!usual || (clientId && !client) || (place.locationId && !location)) return undefined
      const query = asPerson.from('event_settings').select('client_id, location_id, side, event, setting, value').eq('business_id', businessId)
      const rows = rowsOf('the events’ settings', valueRows, await query)
      const values = (keep: (row: z.infer<typeof valueRows>[number]) => boolean): EventValue[] =>
        rows.filter(keep).map(({ side, event, setting, value }) => ({ side, event, setting, value }))
      const chain: { level: Level; values: EventValue[] }[] = [{ level: 'business', values: values((row) => !row.client_id && !row.location_id) }]
      if (clientId) chain.push({ level: 'client', values: values((row) => row.client_id === clientId) })
      if (place.locationId) chain.push({ level: 'location', values: values((row) => row.location_id === place.locationId) })
      const levels = [usual.client_notify_everyone ?? false, client?.client_notify_everyone ?? null, location?.client_notify_everyone ?? null].slice(0, chain.length)
      const own = place.locationId || clientId ? (levels.at(-1) ?? null) : levels[0] ?? false
      const inherited = (levels.slice(0, -1).reverse().find((answer) => answer !== null) ?? false) as boolean
      return { level: chain.at(-1)?.level as Level, chain: chain as EventChain, everyone: { own, inherited: chain.length === 1 ? false : inherited } }
    },
    async save(place: EventPlace, changes) {
      savedBy(
        'Saving the events’ settings',
        await asServer.rpc('save_event_settings', { p_user: userId, p_via: via, p_business: await business(), p_client: place.clientId ?? null, p_location: place.locationId ?? null, p_changes: changes }),
      )
    },
    async saveEveryone(place: EventPlace, everyone) {
      savedBy(
        'Saving who is told',
        await asServer.rpc('save_tell_everyone', { p_user: userId, p_via: via, p_business: await business(), p_client: place.clientId ?? null, p_location: place.locationId ?? null, p_everyone: everyone }),
      )
    },
  }
}
