/**
 * A business's own messaging settings and keys, for the server's senders: the row in
 * `business_messaging` and its keys in Vault. Read with the server's key only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { channelSwitchesOf, type ChannelSwitches, channelValuesFrom } from '../core/settings.ts'
import type { BusinessEmailSettings } from './emailSender.ts'

const row = z
  .object({ email_from_address: z.string().nullable(), email_from_name: z.string().nullable(), reply_to: z.string().nullable() })
  .nullable()

/** A business's email settings, its own key included; undefined when it has none of its own. */
export async function loadBusinessEmail(asServer: SupabaseClient, businessId: string): Promise<BusinessEmailSettings | undefined> {
  const [settings, key] = await Promise.all([
    asServer.from('business_messaging').select('email_from_address, email_from_name, reply_to').eq('business_id', businessId).maybeSingle(),
    asServer.rpc('business_secret', { p_business: businessId, p_kind: 'votel_api_key' }),
  ])
  if (settings.error) throw new Error(`Reading the business's messaging failed: ${settings.error.code}`)
  if (key.error) throw new Error(`Reading the business's key failed: ${key.error.code}`)
  const own = row.parse(settings.data)
  const apiKey = typeof key.data === 'string' ? key.data : null
  if (!own && !apiKey) return undefined
  return { apiKey, fromEmail: own?.email_from_address, fromName: own?.email_from_name, replyTo: own?.reply_to }
}

const memberships = z.array(z.object({ business_id: z.string() }))

/**
 * The business a person belongs to, for an email sent before they sign in (the sign-in code):
 * their earliest membership still in force; undefined for someone in no business yet.
 */
export async function businessOfPerson(asServer: SupabaseClient, userId: string): Promise<string | undefined> {
  const { data, error } = await asServer.from('memberships').select('business_id').eq('user_id', userId).is('removed_at', null).order('created_at').limit(1)
  if (error) throw new Error(`Reading the person's business failed: ${error.code}`)
  return memberships.parse(data)[0]?.business_id
}

const options = z.object({ notification_options: z.object({ channels: z.unknown().optional() }).catch({}) }).nullable()

/** The business's channel switches: which channels it sends on, and to whom; the app's defaults where it has not said. */
export async function loadChannelSwitches(asServer: SupabaseClient, businessId: string): Promise<ChannelSwitches> {
  const { data, error } = await asServer.from('business_settings').select('notification_options').eq('business_id', businessId).maybeSingle()
  if (error) throw new Error(`Reading the business's channels failed: ${error.code}`)
  return channelSwitchesOf({ business: channelValuesFrom(options.parse(data)?.notification_options.channels) })
}

const hosts = z.array(z.object({ host: z.string() }))

/** The address the business's links point at: its main one, else its first. Undefined for a business with none yet. */
export async function loadAppHost(asServer: SupabaseClient, businessId: string): Promise<string | undefined> {
  const { data, error } = await asServer.from('business_domains').select('host').eq('business_id', businessId).order('main', { ascending: false }).order('host').limit(1)
  if (error) throw new Error(`Reading the business's address failed: ${error.code}`)
  return hosts.parse(data)[0]?.host
}
