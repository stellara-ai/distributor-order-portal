/**
 * WhatsApp notices through Votel: the business's WhatsApp channel in its own Votel account, with an
 * approved template and its blanks (core/whatsapp.ts). Votel's `/api/messaging/send` takes
 * `sender_type: whatsapp`, the channel's id as `sender_identifier`, and the number in digits only,
 * country code included (docs/votel/whatsapp.md, verified 2026-12-03).
 *
 * Nothing here logs, or puts in an error, the message, the API key or the number.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import type { WhatsAppMessage } from '../core/whatsapp.ts'

export class WhatsAppSendError extends Error {
  /** Votel refused it as it is (a bad number, an unknown template): trying again would not help. */
  readonly invalid: boolean

  constructor(message: string, { invalid = false }: { invalid?: boolean } = {}) {
    super(message)
    this.name = 'WhatsAppSendError'
    this.invalid = invalid
  }
}

export interface WhatsAppConfig {
  apiHost: string
  apiKey: string
  /** The business's WhatsApp channel in Votel. */
  channelId: string
}

/** Refused as sent: a malformed request or an unknown template or number. Never a key, a limit or a server fault. */
const INVALID = new Set([400, 404, 422])

/** A phone number as Votel takes it for WhatsApp: digits only, "+1 786…" refused. */
export const whatsappNumber = (phone: string): string => phone.replace(/\D/g, '')

export async function sendWhatsApp(config: WhatsAppConfig, phone: string, message: WhatsAppMessage, timeout = 15_000): Promise<void> {
  const recipient = whatsappNumber(phone)
  if (recipient.length < 8) throw new WhatsAppSendError('Not a phone number', { invalid: true })
  let response: Response
  try {
    response = await fetch(new URL('/api/messaging/send', config.apiHost), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': config.apiKey },
      body: JSON.stringify({
        sender_type: 'whatsapp',
        sender_identifier: config.channelId,
        message_data: {
          recipient,
          // Required by Votel; WhatsApp sends the template's own words instead (2026-12-03).
          content: message.text,
          template_name: message.template,
          template_language: message.language,
          template_params: message.params,
        },
      }),
      signal: AbortSignal.timeout(timeout),
    })
  } catch {
    throw new WhatsAppSendError('Could not reach Votel.')
  }
  if (response.ok) return
  const keyHint = response.status === 401 || response.status === 403 ? ' Check the Votel key.' : ''
  throw new WhatsAppSendError(`Votel did not take the WhatsApp (status ${response.status}).${keyHint}`, { invalid: INVALID.has(response.status) })
}

const settings = z.object({ provider_settings: z.object({ whatsapp_channel_id: z.uuid().optional().catch(undefined) }).catch({}) }).nullable()

/**
 * The business's WhatsApp sending: its channel, with its own Votel key, else the project's (as its
 * emails do); undefined without a channel or any key: then nothing goes out on WhatsApp for it.
 */
export async function loadBusinessWhatsApp(asServer: SupabaseClient, businessId: string, apiHost: string, projectKey?: string): Promise<WhatsAppConfig | undefined> {
  const [row, key] = await Promise.all([
    asServer.from('business_messaging').select('provider_settings').eq('business_id', businessId).maybeSingle(),
    asServer.rpc('business_secret', { p_business: businessId, p_kind: 'votel_api_key' }),
  ])
  if (row.error) throw new Error(`Reading the business's messaging failed: ${row.error.code}`)
  if (key.error) throw new Error(`Reading the business's key failed: ${key.error.code}`)
  const channelId = settings.parse(row.data)?.provider_settings.whatsapp_channel_id
  const apiKey = typeof key.data === 'string' ? key.data : projectKey
  return channelId && apiKey ? { apiHost, apiKey, channelId } : undefined
}
