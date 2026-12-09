/**
 * A person's own notifications and event choices in Supabase. Only the server writes these tables, so
 * changes are made with the server's key, and only for the caller's own membership.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { audienceOf } from '../core/permissions.ts'
import type { NotificationStore } from '../use-cases/notifications.ts'
import { readEventBook, readEventChoices } from './eventChains.ts'
import { loadChannelSwitches } from './messagingStore.ts'
import { rowsOf } from './orderTables.ts'

const membershipRows = z
  .array(z.object({
    id: z.string(),
    business_id: z.string(),
    client_id: z.string().nullable(),
    all_locations: z.boolean(),
    told_of_others_orders: z.boolean(),
    membership_locations: z.array(z.object({ location_id: z.string() })),
    roles: z.object({ permissions: z.array(z.string()) }),
  }))
  // Who they are to the notifications: one of a client's people, the office, or a driver.
  .transform((rows) => rows.map(({ roles, ...person }) => ({ ...person, held: roles.permissions, role: audienceOf(person.client_id, roles.permissions) })))

export function createNotificationStore({ asServer, userId }: { asServer: SupabaseClient; userId: string }): NotificationStore {
  const read = async <T>(what: string, schema: z.ZodType<T>, query: PromiseLike<{ data: unknown; error: { code: string; message: string } | null }>) => rowsOf(what, schema, await query)

  /** The caller's membership; one business per person for now, so the first one. */
  const membership = async () =>
    (await read('the membership', membershipRows, asServer.from('memberships').select('id, business_id, client_id, all_locations, told_of_others_orders, membership_locations (location_id), roles!memberships_role_id_business_id_fkey (permissions)').eq('user_id', userId).is('removed_at', null).order('created_at').limit(1)))[0]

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

    async eventContext() {
      const mine = await membership()
      if (!mine) return undefined
      const business = mine.business_id
      const [book, choices, channelSwitches, places] = await Promise.all([
        readEventBook(asServer, business),
        readEventChoices(asServer, [mine.id]),
        loadChannelSwitches(asServer, business),
        mine.role === 'client' && mine.client_id ? locationsOf(mine.client_id, mine.all_locations ? undefined : mine.membership_locations.map((row) => row.location_id)) : Promise.resolve([] as { id: string; everyone: boolean }[]),
      ])
      if (mine.role === 'client') {
        const chains = places.map((place) => book.location(place.id, mine.client_id as string))
        // Offered where one of their locations tells only whoever ordered.
        const othersOrders = places.some((place) => !place.everyone) ? { on: mine.told_of_others_orders } : undefined
        return { side: 'customers' as const, chains, choices, channels: channelSwitches, ...(othersOrders ? { othersOrders } : {}) }
      }
      return { side: 'team' as const, group: mine.role === 'driver' ? ('drivers' as const) : ('office' as const), chains: [book.business], choices, held: mine.held, channels: channelSwitches }
    },

    async setEventChoice({ event: chosen, channel: on, value }) {
      const mine = await membership()
      if (!mine) throw new Error('Saving the choice failed: no membership')
      const { error } = await asServer.rpc('set_event_choice', { p_user: userId, p_business: mine.business_id, p_event: chosen, p_channel: on, p_value: value })
      if (error) throw new Error(`Saving the choice failed: ${error.code}`)
    },

    async setOthersOrders(on) {
      const mine = await membership()
      if (!mine) throw new Error('Saving the choice failed: no membership')
      const { error } = await asServer.rpc('set_others_orders', { p_user: userId, p_business: mine.business_id, p_value: on })
      if (error) throw new Error(`Saving the choice failed: ${error.code}`)
    },

    async setLanguage(language) {
      const { data, error } = await asServer.from('memberships').update({ language }).eq('user_id', userId).is('removed_at', null).select('id')
      if (error) throw new Error(`Saving the language failed: ${error.code}`)
      return data.length
    },
  }

  /**
   * A customer's active locations: all their client's, or those listed. Each with its Tell: whether
   * it tells everyone there, from the location, else its client, else the business.
   */
  async function locationsOf(clientId: string, listed: string[] | undefined): Promise<{ id: string; everyone: boolean }[]> {
    const tell = z.boolean().nullable()
    let query = asServer.from('locations').select('id, client_notify_everyone, clients (client_notify_everyone, businesses (client_notify_everyone))').eq('client_id', clientId).eq('active', true)
    if (listed) query = query.in('id', listed)
    const rows = await read('the locations', z.array(z.object({ id: z.string(), client_notify_everyone: tell, clients: z.object({ client_notify_everyone: tell, businesses: z.object({ client_notify_everyone: z.boolean() }).nullable() }).nullable() })), query)
    return rows.map((row) => ({ id: row.id, everyone: row.client_notify_everyone ?? row.clients?.client_notify_everyone ?? row.clients?.businesses?.client_notify_everyone ?? false }))
  }
}
