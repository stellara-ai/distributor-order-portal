/**
 * App alerts' devices in Supabase (`push_subscriptions`) and the sender through the push services
 * (Apple, Google, Mozilla, Microsoft), signed with the app's alert keys. Written with the server's
 * key only: a person's own devices for the caller, any person's for the notification worker.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import * as z from 'zod'

import type { PushDevice, PushDeviceStore, PushOutcome, PushTools } from '../use-cases/pushDevices.ts'
import { rowsOf } from './orderTables.ts'

const deviceRows = z.array(z.object({ endpoint: z.string(), p256dh: z.string(), auth: z.string() }))
const mine = z.array(z.object({ id: z.string(), business_id: z.string() }))

/** The caller's own devices: kept on their first membership still in force, as their notifications are. */
export function createPushDeviceStore({ asServer, userId }: { asServer: SupabaseClient; userId: string }): PushDeviceStore {
  async function membership() {
    const [found] = rowsOf('the membership', mine, await asServer.from('memberships').select('id, business_id').eq('user_id', userId).is('removed_at', null).order('created_at').limit(1))
    if (!found) throw new Error('Keeping the device failed: no membership')
    return found
  }
  return {
    async add(device) {
      const { id, business_id } = await membership()
      const { error } = await asServer
        .from('push_subscriptions')
        .upsert({ business_id, membership_id: id, endpoint: device.endpoint, p256dh: device.p256dh, auth: device.auth }, { onConflict: 'endpoint' })
      if (error) throw new Error(`Keeping the device failed: ${error.code}`)
    },
    async remove(endpoint) {
      const { id } = await membership()
      const { error } = await asServer.from('push_subscriptions').delete().eq('endpoint', endpoint).eq('membership_id', id)
      if (error) throw new Error(`Forgetting the device failed: ${error.code}`)
    },
    async count() {
      const { id } = await membership()
      const { count, error } = await asServer.from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('membership_id', id)
      if (error) throw new Error(`Counting the devices failed: ${error.code}`)
      return count ?? 0
    },
  }
}

export interface PushKeys {
  publicKey: string
  privateKey: string
}

/** How long a push service keeps an alert for a phone that is off: a day, then it is stale. */
const KEEP_SECONDS = 86_400

/**
 * The worker's tools: each person's devices, their unread count, and sending one alert signed for
 * the business's own address (the push services' contact for the sender).
 */
export function createPushTools(asServer: SupabaseClient, keys: PushKeys, contact: string): PushTools {
  return {
    async devicesOf(membershipId) {
      return rowsOf('the devices', deviceRows, await asServer.from('push_subscriptions').select('endpoint, p256dh, auth').eq('membership_id', membershipId))
    },
    async forget(endpoint) {
      const { error } = await asServer.from('push_subscriptions').delete().eq('endpoint', endpoint)
      if (error) throw new Error(`Forgetting the device failed: ${error.code}`)
    },
    async unreadOf(membershipId) {
      const { count, error } = await asServer.from('notifications').select('id', { count: 'exact', head: true }).eq('membership_id', membershipId).eq('channel', 'in_app').is('read_at', null)
      if (error) throw new Error(`Counting the unread failed: ${error.code}`)
      return count ?? 0
    },
    async send(device: PushDevice, message: string): Promise<PushOutcome> {
      try {
        await webpush.sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, message, {
          vapidDetails: { subject: contact, publicKey: keys.publicKey, privateKey: keys.privateKey },
          TTL: KEEP_SECONDS,
          urgency: 'high',
        })
        await asServer.from('push_subscriptions').update({ last_used_at: new Date().toISOString() }).eq('endpoint', device.endpoint)
        return 'sent'
      } catch (error) {
        // Gone or no longer valid: the device is forgotten. Anything else is tried again later.
        if (error instanceof webpush.WebPushError && (error.statusCode === 404 || error.statusCode === 410)) return 'gone'
        throw new Error(`The push service did not take the alert${error instanceof webpush.WebPushError ? ` (status ${error.statusCode})` : ''}`)
      }
    },
  }
}
