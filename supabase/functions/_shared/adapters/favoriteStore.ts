/** Favorites and reminders in Supabase: read with the person's rights, kept with the server's key for that person, whom the database checks again. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { featuresInForce, keptFeatures } from '../core/customerFeatures.ts'
import type { Weekday } from '../core/ordering.ts'
import type { FavoriteStore } from '../use-cases/favorites.ts'
import { readProducts, rowsOf, savedBy } from './orderTables.ts'

const locationRow = z.object({
  business_id: z.string(),
  price_list_id: z.string().nullable(),
  clients: z.object({ price_list_id: z.string().nullable(), businesses: z.object({ time_zone: z.string() }) }),
})

export function createFavoriteStore({ asPerson, asServer, userId, via = 'portal' }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via?: string }): FavoriteStore {
  async function location(locationId: string) {
    const result = await asPerson.from('locations').select('business_id, price_list_id, clients (price_list_id, businesses (time_zone))').eq('id', locationId).eq('active', true).maybeSingle()
    return rowsOf('the location', locationRow.nullable(), result)
  }
  return {
    async features(locationId) {
      const { data, error } = await asPerson.rpc('location_features', { p_location: locationId })
      if (error) throw new Error(`Reading what the location may use failed: ${error.code}`)
      // The database applies what each feature needs; read again here so a missing key is its default.
      return data === null ? undefined : featuresInForce(keptFeatures(data))
    },
    async favorite(id) {
      const result = await asPerson.from('favorite_orders').select('location_id, days, businesses (order_cutoff)').eq('id', id).maybeSingle()
      const row = z.object({ location_id: z.string(), days: z.array(z.number()), businesses: z.object({ order_cutoff: z.string().nullable() }) }).nullable()
      const found = rowsOf('the favorite', row, result)
      return found ? { locationId: found.location_id, days: found.days as Weekday[], cutoff: found.businesses.order_cutoff } : undefined
    },
    async today(locationId) {
      const found = await location(locationId)
      return found ? new Intl.DateTimeFormat('en-CA', { timeZone: found.clients.businesses.time_zone }).format(new Date()) : undefined
    },
    async listed(locationId, productIds) {
      const found = await location(locationId)
      if (!found) return []
      const products = await readProducts(asPerson, found.business_id, found.price_list_id ?? found.clients.price_list_id, productIds)
      return products.map((product) => product.productId)
    },
    async save({ id, locationId, name, lines, fromOrder }) {
      const rows = lines.map((line) => ({ product_id: line.productId, quantity: line.quantity }))
      savedBy('Saving the favorite', await asServer.rpc('save_favorite', { p_user: userId, p_id: id, p_location: locationId, p_name: name, p_lines: rows, p_from: fromOrder ?? null }))
    },
    async set(id, { name, days, at }) {
      savedBy('Saving the favorite', await asServer.rpc('set_favorite', { p_user: userId, p_id: id, p_name: name, p_days: days, p_at: at }))
    },
    async setLines(id, lines) {
      const rows = lines.map((line) => ({ product_id: line.productId, quantity: line.quantity }))
      savedBy('Saving the favorite', await asServer.rpc('set_favorite_lines', { p_user: userId, p_id: id, p_lines: rows }))
    },
    async remove(id) {
      savedBy('Removing the favorite', await asServer.rpc('remove_favorite', { p_user: userId, p_id: id }))
    },
    async skip(id, day) {
      savedBy('Setting the favorite aside', await asServer.rpc('skip_favorite', { p_user: userId, p_id: id, p_day: day }))
    },
    async setAutoSend(id, on) {
      savedBy('Setting the favorite to send on its own', await asServer.rpc('set_favorite_auto_send', { p_user: userId, p_via: via, p_id: id, p_on: on }))
    },
    async setReminder(locationId, days, at) {
      savedBy('Saving the reminder', await asServer.rpc('set_reminder', { p_user: userId, p_location: locationId, p_days: days, p_at: at }))
    },
  }
}
