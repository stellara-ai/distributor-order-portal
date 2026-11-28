/** The notification worker's database, with the server's key: no person is signed in. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { chefEvents, channels, type ChefEvent, isChefEvent, officeEvents } from '../core/notifications.ts'
import type { Claimed, EventContext, NotifyStore } from '../use-cases/notifyWorker.ts'
import { rowsOf } from './orderTables.ts'

const event = z.enum([...chefEvents, ...officeEvents])
const channel = z.enum(channels)
const language = z.enum(['en', 'es'])
const role = z.enum(['admin', 'driver', 'client'])

const pendingRows = z.array(z.object({
  id: z.number(),
  event,
  order_id: z.string(),
  created_at: z.string(),
  actor_membership_id: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
}))
const orderRow = z.object({ business_id: z.string(), location_id: z.string(), reference: z.string(), delivery_date: z.string(), placed_by: z.string().nullable() })
const locationRow = z.object({ name: z.string(), client_sees_changes: z.boolean().nullable() })
const businessRow = z.object({ name: z.string(), client_sees_changes: z.boolean() })
const memberRows = z.array(z.object({ id: z.string(), role, language, email: z.string(), phone: z.string().nullable(), all_locations: z.boolean(), membership_locations: z.array(z.object({ location_id: z.string() })) }))
const payload = z.object({ title: z.string(), body: z.string(), reference: z.string(), link: z.string().optional() })
const claimedRows = z.array(z.object({ id: z.string(), channel, address: z.string().nullable(), membership_id: z.string().nullable(), language, payload, attempts: z.number() }))

/** How many events one run takes: the rest wait for the next minute. */
const EVENTS_PER_RUN = 100

export function createNotifyStore(asServer: SupabaseClient): NotifyStore {
  const read = async <T>(what: string, schema: z.ZodType<T>, query: PromiseLike<{ data: unknown; error: { code: string; message: string } | null }>) => rowsOf(what, schema, await query)

  return {
    async pendingEvents() {
      const query = asServer.from('notification_events').select('id, event, order_id, created_at, actor_membership_id, details').is('expanded_at', null).order('id').limit(EVENTS_PER_RUN)
      const rows = await read('the events', pendingRows, query)
      return rows.map((row) => ({ id: row.id, event: row.event, orderId: row.order_id, createdAt: row.created_at, actorMembershipId: row.actor_membership_id, details: row.details }))
    },

    async contextOf(source) {
      const order = await read('the order', orderRow, asServer.from('orders').select('business_id, location_id, reference, delivery_date, placed_by').eq('id', source.orderId).single())
      const businessId = order.business_id
      const [location, business, hosts, invoices] = await Promise.all([
        read('the location', locationRow, asServer.from('locations').select('name, client_sees_changes').eq('id', order.location_id).single()),
        read('the business', businessRow, asServer.from('businesses').select('name, client_sees_changes').eq('id', businessId).single()),
        read('the addresses', z.array(z.object({ host: z.string() })), asServer.from('business_domains').select('host').eq('business_id', businessId).order('host').limit(1)),
        read('the invoice', z.array(z.object({ number: z.string() })), asServer.from('invoices').select('number').eq('order_id', source.orderId).eq('status', 'issued').order('revision', { ascending: false }).limit(1)),
      ])

      const chef = isChefEvent(source.event)
      const members = asServer.from('memberships').select('id, role, language, email, phone, all_locations, membership_locations (location_id)').eq('business_id', businessId).is('removed_at', null)
      const people = chef
        ? order.placed_by
          ? (await read('the chef', memberRows, members.eq('id', order.placed_by).eq('role', 'client')))
              // Told only while they may still see the location.
              .filter((member) => member.all_locations || member.membership_locations.some((place) => place.location_id === order.location_id))
          : []
        : await read('the office', memberRows, members.eq('role', 'admin'))
      const ids = people.map((person) => person.id)

      const [defaults, preferences, allowances, addresses, templates] = await Promise.all([
        read('the defaults', z.array(z.object({ event, role, channel, enabled: z.boolean() })), asServer.from('notification_defaults').select('event, role, channel, enabled').eq('business_id', businessId).eq('event', source.event)),
        ids.length === 0
          ? []
          : read('the choices', z.array(z.object({ membership_id: z.string(), event, channel, enabled: z.boolean() })), asServer.from('notification_preferences').select('membership_id, event, channel, enabled').in('membership_id', ids).eq('event', source.event)),
        chef
          ? read('the allowances', z.array(z.object({ location_id: z.string().nullable(), event: z.enum(chefEvents), allowed: z.boolean() })), asServer.from('notification_allowances').select('location_id, event, allowed').eq('business_id', businessId).eq('event', source.event).or(`location_id.is.null,location_id.eq.${order.location_id}`))
          : [],
        chef
          ? read('the location’s addresses', z.array(z.object({ channel: z.enum(['email', 'sms', 'whatsapp']), address: z.string(), language })), asServer.from('location_notification_addresses').select('channel, address, language').eq('location_id', order.location_id))
          : [],
        read('the wording', z.array(z.object({ event, channel, language, subject: z.string().nullable(), body: z.string() })), asServer.from('notification_templates').select('event, channel, language, subject, body').eq('business_id', businessId).eq('event', source.event)),
      ])

      const host = hosts[0]?.host
      const reference = encodeURIComponent(order.reference)
      const context: EventContext = {
        businessId,
        audience: {
          people: people.map((person) => ({ membershipId: person.id, role: person.role, language: person.language, email: person.email, phone: person.phone })),
          addresses,
          locationId: order.location_id,
          clientSeesChanges: location.client_sees_changes ?? business.client_sees_changes,
          businessDefaults: defaults,
          preferences: preferences.map((value) => ({ membershipId: value.membership_id, event: value.event, channel: value.channel, enabled: value.enabled })),
          allowances: allowances.map((value) => ({ locationId: value.location_id, event: value.event as ChefEvent, allowed: value.allowed })),
        },
        facts: { business: business.name, reference: order.reference, location: location.name, date: order.delivery_date, ...(invoices[0] ? { invoice: invoices[0].number } : {}) },
        templates,
        links: host ? { chef: `https://${host}/order/history?order=${reference}`, office: `https://${host}/office/orders/${reference}` } : {},
      }
      return context
    },

    async add(notifications) {
      const at = new Date().toISOString()
      const rows = notifications.map((row) => ({
        business_id: row.businessId,
        membership_id: row.membershipId ?? null,
        address: row.address ?? null,
        event: row.event,
        channel: row.channel,
        language: row.language,
        order_id: row.orderId,
        payload: row.payload,
        dedupe_key: row.dedupeKey,
        // The in-app list is the delivery: it is there once it is kept.
        ...(row.channel === 'in_app' ? { status: 'sent', sent_at: at } : {}),
      }))
      const inApp = rows.filter((row) => row.channel === 'in_app')
      const others = rows.filter((row) => row.channel !== 'in_app')
      for (const batch of [inApp, others]) {
        if (batch.length === 0) continue
        const { error } = await asServer.from('notifications').upsert(batch, { onConflict: 'dedupe_key', ignoreDuplicates: true })
        if (error) throw new Error(`Keeping the notifications failed: ${error.code}`)
      }
    },

    async markExpanded(ids) {
      const { error } = await asServer.from('notification_events').update({ expanded_at: new Date().toISOString() }).in('id', ids).is('expanded_at', null)
      if (error) throw new Error(`Recording the events failed: ${error.code}`)
    },

    async lateCandidates() {
      const businesses = await read('the cutoffs', z.array(z.object({ id: z.string(), order_cutoff: z.string(), time_zone: z.string() })), asServer.from('businesses').select('id, order_cutoff, time_zone').not('order_cutoff', 'is', null))
      if (businesses.length === 0) return []
      // Two days ahead covers every time zone; the worker checks each against its own cutoff.
      const until = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
      const orders = await read('the open orders', z.array(z.object({ id: z.string(), business_id: z.string(), delivery_date: z.string() })), asServer.from('orders').select('id, business_id, delivery_date').eq('status', 'sent').in('business_id', businesses.map((value) => value.id)).lte('delivery_date', until).limit(500))
      if (orders.length === 0) return []
      const told = await read('what was told', z.array(z.object({ dedupe_key: z.string() })), asServer.from('notifications').select('dedupe_key').eq('event', 'order_not_invoiced').in('order_id', orders.map((value) => value.id)))
      const keys = told.map((row) => row.dedupe_key)
      return orders.flatMap((order) => {
        const owner = businesses.find((value) => value.id === order.business_id)
        if (!owner || keys.some((key) => key.startsWith(`late:${order.id}:${order.delivery_date}:`))) return []
        return [{ orderId: order.id, deliveryDate: order.delivery_date, cutoff: owner.order_cutoff, timeZone: owner.time_zone }]
      })
    },

    async claim() {
      const rows = await read('what is due', claimedRows, asServer.rpc('claim_notifications', { p_limit: 50 }))
      return rows.map((row): Claimed => ({ id: row.id, channel: row.channel, address: row.address, membershipId: row.membership_id, language: row.language, payload: row.payload, attempts: row.attempts }))
    },

    async finish(id, outcome) {
      const change =
        outcome.status === 'sent'
          ? { status: 'sent', sent_at: new Date().toISOString(), error: null }
          : outcome.status === 'skipped'
            ? { status: 'skipped', error: outcome.error }
            : { status: 'failed', error: outcome.error, next_try_at: outcome.nextTryAt }
      const { error } = await asServer.from('notifications').update(change).eq('id', id).eq('status', 'sending')
      if (error) throw new Error(`Recording the notification failed: ${error.code}`)
    },
  }
}
