/**
 * Favorites that send on their own, in Supabase. The clock reads and writes with the server's key; an
 * order it sends goes through save_chef_order in the name of whoever set it, which checks again that
 * they may order there. A person reads their location's sends with their own rights and answers
 * through answer_scheduled_send, which checks the same.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { featuresInForce, keptFeatures } from '../core/customerFeatures.ts'
import type { FavoriteLine } from '../core/favorites.ts'
import type { IsoDate, Weekday } from '../core/ordering.ts'
import { sendStatuses } from '../core/scheduledSends.ts'
import type { ScheduledSendStore, SendAnswerStore, SendCandidate } from '../use-cases/scheduledSends.ts'
import { createChefOrderStore } from './chefOrderStore.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const weekdays = z.array(z.number().int().min(0).max(6)).transform((list) => list as Weekday[])
const lines = z.array(z.object({ product_id: z.string(), quantity: z.number() })).transform((list): FavoriteLine[] => list.map((line) => ({ productId: line.product_id, quantity: line.quantity })))
const status = z.enum(sendStatuses)

const candidateRows = z.array(
  z.object({
    id: z.string(),
    business_id: z.string(),
    location_id: z.string(),
    name: z.string(),
    lines,
    days: weekdays,
    ready_at: z.string(),
    auto_send_by: z.string().nullable(),
    auto_send_by_name: z.string().nullable(),
    auto_send_told: z.boolean(),
    businesses: z.object({ time_zone: z.string(), order_cutoff: z.string().nullable(), delivery_weekdays: weekdays }),
    favorite_skips: z.array(z.object({ day: z.string() })),
    scheduled_sends: z.array(z.object({ id: z.string(), day: z.string(), status, delivery_date: z.string().nullable() })),
  }),
)

/** Sends a day and more back are settled; the clock looks only at these. */
const recentDays = 3

export function createScheduledSendStore(asServer: SupabaseClient): ScheduledSendStore {
  return {
    async candidates() {
      const since = new Date(Date.now() - recentDays * 86_400_000).toISOString().slice(0, 10)
      const rows = rowsOf(
        'the favorites that send on their own',
        candidateRows,
        await asServer
          .from('favorite_orders')
          .select('id, business_id, location_id, name, lines, days, ready_at, auto_send_by, auto_send_by_name, auto_send_told, businesses (time_zone, order_cutoff, delivery_weekdays), favorite_skips (day), scheduled_sends (id, day, status, delivery_date)')
          // Days taken away, a send held earlier still closes at its cutoff.
          .eq('auto_send', true)
          .gte('favorite_skips.day', since)
          .gte('scheduled_sends.day', since),
      )
      const locations = [...new Set(rows.map((row) => row.location_id))]
      const featureRows =
        locations.length === 0 ? [] : rowsOf('what the locations may use', z.array(z.object({ location_id: z.string(), features: z.unknown() })), await asServer.rpc('features_at', { p_locations: locations }))
      const features = new Map(featureRows.map((row) => [row.location_id, featuresInForce(keptFeatures(row.features))]))
      return rows.flatMap((row): SendCandidate[] =>
        row.auto_send_by && row.auto_send_by_name
          ? [
              {
                id: row.id,
                businessId: row.business_id,
                locationId: row.location_id,
                name: row.name,
                lines: row.lines,
                days: row.days,
                at: row.ready_at.slice(0, 5),
                timeZone: row.businesses.time_zone,
                cutoff: row.businesses.order_cutoff,
                deliveryWeekdays: row.businesses.delivery_weekdays,
                allowed: (features.get(row.location_id) ?? featuresInForce({})).autoSend,
                setBy: { userId: row.auto_send_by, name: row.auto_send_by_name },
                told: row.auto_send_told,
                skipped: row.favorite_skips.map((skip) => skip.day),
                sends: row.scheduled_sends.map((send) => ({ id: send.id, day: send.day, status: send.status, deliveryDate: send.delivery_date })),
              },
            ]
          : [],
      )
    },

    async check(candidate, deliveryDate) {
      const [orders, listed] = await Promise.all([
        rowsOf(
          'the day’s orders',
          z.array(z.object({ reference: z.string() })),
          await asServer.from('orders').select('reference').eq('location_id', candidate.locationId).eq('delivery_date', deliveryDate).neq('status', 'canceled').order('sent_at').limit(1),
        ),
        this.ordersAs(candidate.setBy.userId).products(candidate.locationId, candidate.lines.map((line) => line.productId)),
      ])
      const known = new Set(listed.map((product) => product.productId))
      return { ...(orders[0] ? { existing: orders[0].reference } : {}), gone: candidate.lines.filter((line) => !known.has(line.productId)).length }
    },

    async record(candidate, day, record) {
      const row = {
        business_id: candidate.businessId,
        location_id: candidate.locationId,
        favorite_id: candidate.id,
        favorite_name: candidate.name,
        day,
        delivery_date: record.deliveryDate,
        status: record.status,
        reason: record.reason ?? null,
        // Kept as they were unless given: a held send closed keeps the order that was already there.
        ...(record.reference ? { reference: record.reference } : {}),
        ...(record.existing ? { existing_reference: record.existing } : {}),
        set_by_name: candidate.setBy.name,
        updated_at: new Date().toISOString(),
      }
      const saved = rowsOf('the send', z.object({ id: z.string() }), await asServer.from('scheduled_sends').upsert(row, { onConflict: 'favorite_id,day' }).select('id').single())
      return saved.id
    },

    async asked(sendId, told) {
      const names = rowsOf(
        'who was told',
        z.array(z.object({ id: z.string(), name: z.string() })),
        await asServer.from('memberships').select('id, name').in('id', told.map((person) => person.membershipId)),
      )
      const nameOf = new Map(names.map((person) => [person.id, person.name]))
      const asked = told.map((person) => ({ name: nameOf.get(person.membershipId) ?? '', channels: person.channels }))
      const { error } = await asServer.from('scheduled_sends').update({ asked, asked_at: new Date().toISOString() }).eq('id', sendId)
      if (error) throw new Error(`Keeping who was told failed: ${error.code}`)
    },

    ordersAs(userId) {
      return createChefOrderStore({ asPerson: asServer, asServer, userId, via: 'schedule' })
    },

    async markOrder(locationId, reference, sendId) {
      const { error } = await asServer.from('orders').update({ scheduled_send_id: sendId }).eq('location_id', locationId).eq('reference', reference)
      if (error) throw new Error(`Marking the order as sent on a schedule failed: ${error.code}`)
    },

    async markTold(favoriteId) {
      const { error } = await asServer.from('favorite_orders').update({ auto_send_told: true }).eq('id', favoriteId)
      if (error) throw new Error(`Keeping that everyone was told failed: ${error.code}`)
    },
  }
}

const sendRow = z
  .object({
    id: z.string(),
    location_id: z.string(),
    favorite_id: z.string().nullable(),
    day: z.string(),
    delivery_date: z.string().nullable(),
    status,
    favorite_orders: z.object({ lines }).nullable(),
  })
  .nullable()

export function createSendAnswerStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): SendAnswerStore {
  return {
    async send(id) {
      const row = rowsOf('the send', sendRow, await asPerson.from('scheduled_sends').select('id, location_id, favorite_id, day, delivery_date, status, favorite_orders (lines)').eq('id', id).maybeSingle())
      return row
        ? { id: row.id, locationId: row.location_id, favoriteId: row.favorite_id, day: row.day as IsoDate, deliveryDate: row.delivery_date, status: row.status, lines: row.favorite_orders?.lines ?? [] }
        : undefined
    },
    async features(locationId) {
      const { data, error } = await asPerson.rpc('location_features', { p_location: locationId })
      if (error) throw new Error(`Reading what the location may use failed: ${error.code}`)
      return data === null ? undefined : featuresInForce(keptFeatures(data))
    },
    async answer(id, answer, reference) {
      const saved = savedBy('Answering the send', await asServer.rpc('answer_scheduled_send', { p_user: userId, p_via: via, p_send: id, p_answer: answer, p_reference: reference ?? null }))
      return status.parse(saved)
    },
  }
}
