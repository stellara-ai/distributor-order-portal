import type { Weekday } from '@core/ordering'
import { sendReasons, sendStatuses } from '@core/scheduledSends'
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
    auto_send: z.boolean(),
    auto_send_by_name: z.string().nullable(),
    made_by_name: z.string().nullable(),
    last_ordered_at: z.string().nullable(),
  }),
)
const sendRows = z.array(
  z.object({
    id: z.string(),
    favorite_id: z.string().nullable(),
    favorite_name: z.string(),
    day: z.string(),
    delivery_date: z.string().nullable(),
    status: z.enum(sendStatuses),
    reason: z.enum(sendReasons).nullable(),
    reference: z.string().nullable(),
    existing_reference: z.string().nullable(),
    set_by_name: z.string(),
    asked: z.array(z.object({ name: z.string(), channels: z.array(z.string()) })).catch([]),
    answered_by_name: z.string().nullable(),
    answered_at: z.string().nullable(),
  }),
)
/** How far back a location's sends are shown. */
const SENDS_DAYS = 60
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
      const sendsSince = new Date(Date.now() - SENDS_DAYS * 86_400_000).toISOString().slice(0, 10)
      const [{ business }, favorites, skips, reminders, sends] = await Promise.all([
        placeOf(customerView() ? 'staff' : 'client'),
        api().from('favorite_orders').select('id, location_id, name, lines, days, ready_at, from_order, auto_send, auto_send_by_name, made_by_name, last_ordered_at').eq('location_id', locationId).order('created_at'),
        api().from('favorite_skips').select('favorite_id, day').eq('location_id', locationId).gte('day', since),
        api().from('order_reminders').select('location_id, days, remind_at').eq('location_id', locationId),
        api()
          .from('scheduled_sends')
          .select('id, favorite_id, favorite_name, day, delivery_date, status, reason, reference, existing_reference, set_by_name, asked, answered_by_name, answered_at')
          .eq('location_id', locationId)
          .gte('day', sendsSince)
          .order('day', { ascending: false })
          .order('created_at', { ascending: false }),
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
          ...(row.auto_send && row.auto_send_by_name ? { autoSend: { by: row.auto_send_by_name } } : {}),
          ...(row.made_by_name ? { madeBy: row.made_by_name } : {}),
          ...(row.last_ordered_at ? { lastOrderedAt: row.last_ordered_at } : {}),
        })),
        skips: read('what is set aside', skipRows, skips).map((row) => ({ favoriteId: row.favorite_id, day: row.day })),
        reminder: reminder ? { locationId: reminder.location_id, days: reminder.days, at: reminder.remind_at.slice(0, 5) } : null,
        timeZone: business.timeZone,
        sends: read('the scheduled sends', sendRows, sends).map((row) => ({
          id: row.id,
          favoriteId: row.favorite_id,
          favoriteName: row.favorite_name,
          day: row.day,
          deliveryDate: row.delivery_date,
          status: row.status,
          reason: row.reason,
          reference: row.reference,
          existing: row.existing_reference,
          setBy: row.set_by_name,
          asked: row.asked,
          answeredBy: row.answered_by_name,
          answeredAt: row.answered_at,
        })),
      }
    },
    async saveFavorite({ id, locationId, name, lines, fromOrder }) {
      await callUseCase('orders', 'saveFavorite', { id, locationId, name, lines, ...(fromOrder ? { fromOrder } : {}) })
    },
    async setFavoriteLines(id, lines) {
      await callUseCase('orders', 'setFavoriteLines', { id, lines })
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
    async setAutoSend(id, on) {
      await callUseCase('orders', 'setFavoriteAutoSend', { id, on })
    },
    async answerSend(id, answer) {
      await callUseCase('orders', 'answerScheduledSend', { id, answer })
    },
  }
}
