/**
 * The events' settings of a business, read once, as chains: the business's answers alone, or for a
 * location the business's, its client's and its own (core/events.ts). Read with the server's key:
 * the settings belong to the business, not to whoever is told.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { type EventChain, type EventChoice, eventChannels, eventSettings, type EventValue, orderEvents, sides } from '../core/events.ts'
import { rowsOf } from './orderTables.ts'

const valueRows = z.array(
  z.object({ client_id: z.string().nullable(), location_id: z.string().nullable(), side: z.enum(sides), event: z.enum(orderEvents), setting: z.enum(eventSettings), value: z.boolean() }),
)
const choiceRows = z.array(z.object({ membership_id: z.string(), event: z.enum(orderEvents), channel: z.enum(eventChannels), value: z.boolean() }))

export interface EventBook {
  /** The business's own answers. */
  business: EventChain
  /** A location's chain: the business's answers, its client's, its own. */
  location(locationId: string, clientId: string): EventChain
}

export async function readEventBook(asServer: SupabaseClient, businessId: string): Promise<EventBook> {
  const rows = rowsOf('the events’ settings', valueRows, await asServer.from('event_settings').select('client_id, location_id, side, event, setting, value').eq('business_id', businessId))
  const values = (keep: (row: z.infer<typeof valueRows>[number]) => boolean): EventValue[] => rows.filter(keep).map(({ side, event, setting, value }) => ({ side, event, setting, value }))
  const business = values((row) => !row.client_id && !row.location_id)
  return {
    business: [{ level: 'business', values: business }],
    location: (locationId, clientId) => [
      { level: 'business', values: business },
      { level: 'client', values: values((row) => row.client_id === clientId) },
      { level: 'location', values: values((row) => row.location_id === locationId) },
    ],
  }
}

/** The people's own choices, by membership. */
export async function readEventChoices(asServer: SupabaseClient, membershipIds: readonly string[]): Promise<(EventChoice & { membershipId: string })[]> {
  if (membershipIds.length === 0) return []
  const rows = rowsOf('the choices', choiceRows, await asServer.from('event_choices').select('membership_id, event, channel, value').in('membership_id', [...membershipIds]))
  return rows.map((row) => ({ membershipId: row.membership_id, event: row.event, channel: row.channel, on: row.value }))
}
