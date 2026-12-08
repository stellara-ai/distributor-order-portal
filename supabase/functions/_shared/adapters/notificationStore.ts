/**
 * A person's own notifications and choices in Supabase. Only the server writes these tables, so
 * changes are made with the server's key, and only for the caller's own membership.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { allEvents, channels, chefEvents } from '../core/notifications.ts'
import { audienceOf } from '../core/permissions.ts'
import type { ChoiceContext, NotificationStore } from '../use-cases/notifications.ts'
import { readEventBook, readEventChoices } from './eventChains.ts'
import { loadChannelSwitches } from './messagingStore.ts'
import { rowsOf } from './orderTables.ts'

const event = z.enum(allEvents)
const channel = z.enum(channels)
const role = z.enum(['admin', 'driver', 'client'])

const membershipRows = z
  .array(z.object({
    id: z.string(),
    business_id: z.string(),
    client_id: z.string().nullable(),
    channels: z.array(channel),
    all_locations: z.boolean(),
    membership_locations: z.array(z.object({ location_id: z.string() })),
    roles: z.object({ permissions: z.array(z.string()) }),
  }))
  // Who they are to the notifications: one of a client's people, the office, or a driver.
  .transform((rows) => rows.map(({ roles, ...person }) => ({ ...person, role: audienceOf(person.client_id, roles.permissions) })))
const locationRows = z.array(z.object({ id: z.string(), client_sees_changes: z.boolean().nullable() }))
const businessRows = z.array(z.object({ client_sees_changes: z.boolean() }))
const defaultRows = z.array(z.object({ event, role, channel, enabled: z.boolean() }))
const allowanceRows = z.array(z.object({ location_id: z.string().nullable(), event: z.enum(chefEvents), allowed: z.boolean() }))
const preferenceRows = z.array(z.object({ event, channel, enabled: z.boolean() }))

export function createNotificationStore({ asServer, userId }: { asServer: SupabaseClient; userId: string }): NotificationStore {
  const read = async <T>(what: string, schema: z.ZodType<T>, query: PromiseLike<{ data: unknown; error: { code: string; message: string } | null }>) => rowsOf(what, schema, await query)

  /** The caller's membership; one business per person for now, so the first one. */
  const membership = async () =>
    (await read('the membership', membershipRows, asServer.from('memberships').select('id, business_id, client_id, channels, all_locations, membership_locations (location_id), roles!memberships_role_id_business_id_fkey (permissions)').eq('user_id', userId).is('removed_at', null).order('created_at').limit(1)))[0]

  return {
    async markRead(which) {
      const mine = rowsOf('the memberships', z.array(z.object({ id: z.string() })), await asServer.from('memberships').select('id').eq('user_id', userId).is('removed_at', null))
      if (mine.length === 0) return 0
      let change = asServer
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .in('membership_id', mine.map((row) => row.id))
        .eq('channel', 'in_app')
        .is('read_at', null)
      if (which !== 'all') change = change.in('id', which)
      const { data, error } = await change.select('id')
      if (error) throw new Error(`Marking the notifications read failed: ${error.code}`)
      return data.length
    },

    async choiceContext(): Promise<ChoiceContext | undefined> {
      const mine = await membership()
      if (!mine) return undefined
      const business = mine.business_id
      const [defaults, preferences, allowances, places, channelSwitches] = await Promise.all([
        read('the defaults', defaultRows, asServer.from('notification_defaults').select('event, role, channel, enabled').eq('business_id', business)),
        read('the choices', preferenceRows, asServer.from('notification_preferences').select('event, channel, enabled').eq('membership_id', mine.id)),
        mine.role === 'client' ? read('the allowances', allowanceRows, asServer.from('notification_allowances').select('location_id, event, allowed').eq('business_id', business)) : [],
        mine.role === 'client' && mine.client_id ? placesOf(mine.client_id, mine.all_locations ? undefined : mine.membership_locations.map((row) => row.location_id), business) : [],
        loadChannelSwitches(asServer, business),
      ])
      return {
        membershipId: mine.id,
        role: mine.role,
        places,
        allowances: allowances.map((row) => ({ locationId: row.location_id, event: row.event, allowed: row.allowed })),
        defaults: defaults.map((row) => ({ event: row.event, role: row.role, channel: row.channel, enabled: row.enabled })),
        preferences: preferences.map((row) => ({ membershipId: mine.id, event: row.event, channel: row.channel, enabled: row.enabled })),
        channels: channelSwitches,
        offered: mine.channels,
      }
    },

    async eventContext() {
      const mine = await membership()
      if (!mine) return undefined
      const business = mine.business_id
      const [book, choices, channelSwitches, places] = await Promise.all([
        readEventBook(asServer, business),
        readEventChoices(asServer, [mine.id]),
        loadChannelSwitches(asServer, business),
        mine.role === 'client' && mine.client_id ? locationsOf(mine.client_id, mine.all_locations ? undefined : mine.membership_locations.map((row) => row.location_id)) : Promise.resolve([]),
      ])
      if (mine.role === 'client') return { side: 'customers' as const, chains: places.map((place) => book.location(place, mine.client_id as string)), choices, channels: channelSwitches }
      return { side: 'team' as const, group: mine.role === 'driver' ? ('drivers' as const) : ('office' as const), chains: [book.business], choices, channels: channelSwitches }
    },

    async setEventChoice({ event: chosen, channel: on, value }) {
      const mine = await membership()
      if (!mine) throw new Error('Saving the choice failed: no membership')
      const { error } = await asServer.rpc('set_event_choice', { p_user: userId, p_business: mine.business_id, p_event: chosen, p_channel: on, p_value: value })
      if (error) throw new Error(`Saving the choice failed: ${error.code}`)
    },

    async setChoice({ event: chosen, channel: on, enabled }) {
      const mine = await membership()
      if (!mine) throw new Error('Saving the choice failed: no membership')
      const { error } = await asServer.rpc('set_notification_choice', { p_user: userId, p_business: mine.business_id, p_event: chosen, p_channel: on, p_enabled: enabled })
      if (error) throw new Error(`Saving the choice failed: ${error.code}`)
    },

    async setLanguage(language) {
      const { data, error } = await asServer.from('memberships').update({ language }).eq('user_id', userId).is('removed_at', null).select('id')
      if (error) throw new Error(`Saving the language failed: ${error.code}`)
      return data.length
    },
  }

  /** A customer's active locations: all their client's, or those listed. */
  async function locationsOf(clientId: string, listed: string[] | undefined): Promise<string[]> {
    let query = asServer.from('locations').select('id').eq('client_id', clientId).eq('active', true)
    if (listed) query = query.in('id', listed)
    return (await read('the locations', z.array(z.object({ id: z.string() })), query)).map((row) => row.id)
  }

  /** A chef's locations (all their client's, or those listed), each with whether it shows changes. */
  async function placesOf(clientId: string, listed: string[] | undefined, business: string) {
    let query = asServer.from('locations').select('id, client_sees_changes').eq('client_id', clientId).eq('active', true)
    if (listed) query = query.in('id', listed)
    const [locations, owner] = await Promise.all([
      read('the locations', locationRows, query),
      read('the business', businessRows, asServer.from('businesses').select('client_sees_changes').eq('id', business)),
    ])
    const fallback = owner[0]?.client_sees_changes ?? true
    return locations.map((row) => ({ id: row.id, seesChanges: row.client_sees_changes ?? fallback }))
  }
}
