/**
 * A business's own messaging settings and keys, for the server's senders: the row in
 * `business_messaging` and its keys in Vault. Read with the server's key only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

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
