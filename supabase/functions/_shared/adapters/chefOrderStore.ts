/**
 * The chef's orders in Supabase. Orders are read with the person's own rights, so row-level
 * security decides what they may see; what the rules need and the save itself use the
 * server's key, always for that person.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { deliverySetting } from '../core/deliverySetting.ts'
import type { Weekday } from '../core/ordering.ts'
import type { ChefOrderStore } from '../use-cases/chefOrders.ts'
import { itemsOf, readOrder, readProducts, rowsOf, savedBy } from './orderTables.ts'

const weekday = z.custom<Weekday>((day) => Number.isInteger(day) && Number(day) >= 0 && Number(day) <= 6)
const locationRow = z.object({
  business_id: z.string(),
  client_id: z.string(),
  price_list_id: z.string().nullable(),
  // A location belongs to its business through its client.
  clients: z.object({
    price_list_id: z.string().nullable(),
    businesses: z.object({ time_zone: z.string(), delivery_weekdays: z.array(weekday), delivery_times: deliverySetting }),
  }),
})
const memberRow = z.object({ name: z.string(), email: z.string(), phone: z.string().nullable() })
export function createChefOrderStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): ChefOrderStore {
  async function location(locationId: string) {
    const result = await asPerson
      .from('locations')
      .select('business_id, client_id, price_list_id, clients (price_list_id, businesses (time_zone, delivery_weekdays, delivery_times))')
      .eq('id', locationId)
      .eq('active', true)
      .maybeSingle()
    return rowsOf('the location', locationRow.nullable(), result)
  }

  const order = (locationId: string, reference: string) => readOrder(asPerson, { location_id: locationId, reference })

  return {
    order,
    async place(locationId) {
      const found = await location(locationId)
      if (!found) return undefined
      // Staff read every location too: only a client's user orders.
      const result = await asPerson
        .from('memberships')
        .select('name, email, phone')
        .eq('user_id', userId)
        .eq('business_id', found.business_id)
        .eq('client_id', found.client_id)
        .is('removed_at', null)
        .maybeSingle()
      const member = rowsOf('the membership', memberRow.nullable(), result)
      if (!member) return undefined
      const { time_zone: timeZone, delivery_weekdays: deliveryWeekdays, delivery_times: deliveryTimes } = found.clients.businesses
      return {
        person: { name: member.name, email: member.email, ...(member.phone ? { phone: member.phone } : {}) },
        today: new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date()),
        deliveryWeekdays,
        deliveryTimes,
      }
    },
    async products(locationId, ids) {
      const found = await location(locationId)
      if (!found) return []
      return readProducts(asPerson, found.business_id, found.price_list_id ?? found.clients.price_list_id, ids)
    },
    async submitted(locationId, submitKey) {
      const result = await asPerson.from('order_submissions').select('orders!inner (reference, location_id)').eq('submit_key', submitKey).eq('orders.location_id', locationId).maybeSingle()
      const row = rowsOf('the send', z.object({ orders: z.object({ reference: z.string() }) }).nullable(), result)
      return row ? order(locationId, row.orders.reference) : undefined
    },
    async save({ action, locationId, submitKey, seen, favoriteId, order: wanted }) {
      const answer = await asServer.rpc('save_chef_order', {
        p_user: userId,
        p_via: via,
        p_action: action,
        p_submit_key: submitKey ?? null,
        p_seen_revision: seen ?? null,
        p_order: {
          location_id: locationId,
          reference: wanted.reference ?? null,
          revision: wanted.revision,
          delivery_date: wanted.deliveryDate,
          moved_from: wanted.moved?.from ?? null,
          moved_at: wanted.moved?.at ?? null,
          delivery_time: wanted.deliveryTime ?? null,
          note: wanted.note,
          chef_change: wanted.chefChange ?? null,
          cancel_request: wanted.cancelRequest ?? null,
          items: itemsOf(wanted),
          favorite_id: favoriteId ?? null,
        },
      })
      return z.string().parse(savedBy('Saving the order', answer))
    },
  }
}
