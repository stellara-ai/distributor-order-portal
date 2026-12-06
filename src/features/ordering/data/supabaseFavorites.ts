import type { Weekday } from '@core/ordering'
import * as z from 'zod'

import { placeOf } from '@/shared/api/business'
import { api } from '@/shared/api/client'
import { callUseCase } from '@/shared/api/useCase'
import type { FavoritesSource } from './favorites'
import { customerView } from '@/shared/customerView'

const days = z.array(z.number().int().min(0).max(6)).transform((list) => list as Weekday[])
const favoriteRows = z.array(
  z.object({
    id: z.string(),
    location_id: z.string(),
    name: z.string(),
    lines: z.array(z.object({ product_id: z.string(), quantity: z.number() })),
    days,
    ready_at: z.string(),
    from_order: z.string().nullable(),
  }),
)
const skipRows = z.array(z.object({ favorite_id: z.string(), day: z.string() }))
const reminderRows = z.array(z.object({ location_id: z.string(), days, remind_at: z.string() }))

const read = <T>(what: string, schema: z.ZodType<T>, { data, error }: { data: unknown; error: { code: string } | null }): T => {
  if (error) throw new Error(`Reading ${what} failed: ${error.code}`)
  return schema.parse(data)
}

/** Favorites and reminders read as the signed-in person (row-level security decides which), written through the orders use cases. */
export function createSupabaseFavorites(): FavoritesSource {
  return {
    async getFavorites(locationId) {
      // Set aside today or later only: older days no longer matter.
      const since = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)
      const [{ business }, favorites, skips, reminders] = await Promise.all([
        placeOf(customerView() ? 'staff' : 'client'),
        api().from('favorite_orders').select('id, location_id, name, lines, days, ready_at, from_order').eq('location_id', locationId).order('created_at'),
        api().from('favorite_skips').select('favorite_id, day').eq('location_id', locationId).gte('day', since),
        api().from('order_reminders').select('location_id, days, remind_at').eq('location_id', locationId),
      ])
      const reminder = read('the reminder', reminderRows, reminders)[0]
      return {
        favorites: read('the favorites', favoriteRows, favorites).map((row) => ({
          id: row.id,
          locationId: row.location_id,
          name: row.name,
          lines: row.lines.map((line) => ({ productId: line.product_id, quantity: line.quantity })),
          days: row.days,
          at: row.ready_at.slice(0, 5),
          ...(row.from_order ? { fromOrder: row.from_order } : {}),
        })),
        skips: read('what is set aside', skipRows, skips).map((row) => ({ favoriteId: row.favorite_id, day: row.day })),
        reminder: reminder ? { locationId: reminder.location_id, days: reminder.days, at: reminder.remind_at.slice(0, 5) } : null,
        timeZone: business.timeZone,
      }
    },
    async saveFavorite({ id, locationId, name, lines, fromOrder }) {
      await callUseCase('orders', 'saveFavorite', { id, locationId, name, lines, ...(fromOrder ? { fromOrder } : {}) })
    },
    async setFavorite({ id, name, days: chosen, at }) {
      await callUseCase('orders', 'setFavorite', { id, name, days: chosen, at })
    },
    async removeFavorite(id) {
      await callUseCase('orders', 'removeFavorite', { id })
    },
    async skipFavorite(id, locationId) {
      await callUseCase('orders', 'skipFavorite', { id, locationId })
    },
    async setReminder({ locationId, days: chosen, at }) {
      await callUseCase('orders', 'setReminder', { locationId, days: chosen, at })
    },
  }
}
