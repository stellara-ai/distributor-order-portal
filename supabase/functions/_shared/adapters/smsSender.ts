/**
 * Text-message notices through Votel: from the business's own number in its own Votel account, which
 * the carriers registered under the business's brand and campaign (10DLC). Votel's
 * `/api/messaging/send` takes `sender_type: sms`, the number's SMS channel id as
 * `sender_identifier`, and `SMSMessageData`: `recipient`, `content`, `sender` (Votel's API reference,
 * "Send Message", read 2026-12-09). The same route as WhatsApp, so the channel id is all the
 * business keeps; `/api/sms/send` would need the number's own id, which Votel does not show.
 *
 * A text goes only to a number whose latest answer about order texts is yes (`sms_consents`), read
 * when it is sent, so a STOP or an answer changed since the notice was made holds.
 *
 * Nothing here logs, or puts in an error, the text, the API key or the number.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { usPhone } from '../core/phone.ts'

export class SmsSendError extends Error {
  /** Votel refused it as it is (a bad number, a number that sent STOP): trying again would not help. */
  readonly invalid: boolean

  constructor(message: string, { invalid = false }: { invalid?: boolean } = {}) {
    super(message)
    this.name = 'SmsSendError'
    this.invalid = invalid
  }
}

export interface SmsConfig {
  apiHost: string
  apiKey: string
  /** The business's texting number's SMS channel in Votel. */
  channelId: string
  /** That number, as it sends. */
  from: string
}

/** Refused as sent: a malformed request or an unknown number. Never a key, a limit or a server fault. */
const INVALID = new Set([400, 404, 422])

const said = z.object({ success: z.boolean().optional(), status: z.string().optional().catch(undefined), error: z.string().nullish().catch(undefined), error_message: z.string().nullish().catch(undefined), message: z.string().nullish().catch(undefined) }).catch({})
const answer = said.and(z.object({ results: z.array(said).optional().catch(undefined), data: said.optional().catch(undefined) }).catch({}))

const NOT_SENT = /fail|reject|error|undeliver|block|opt/i

/** Votel's reason, without any phone number in it. */
const reason = (text: string): string => text.replace(/\+?\d[\d\s().-]{6,}\d/g, '…').slice(0, 200)

/**
 * What Votel's answer says it did. A 200 can still say it did not send (success false, a failed
 * status, an error), at the top or for the one recipient (results, data). Gives Votel's reason.
 */
function notSent(body: unknown): string | undefined {
  const parsed = answer.parse(body)
  for (const one of [parsed, parsed.data, ...(parsed.results ?? [])]) {
    if (!one) continue
    const why = one.error ?? one.error_message ?? (one.success === false || (one.status && NOT_SENT.test(one.status)) ? (one.message ?? one.status ?? 'not sent') : undefined)
    if (why) return reason(why)
  }
  return undefined
}

/** A notice, or a sign-in code (sent as Votel's one-time code type). */
export type SmsKind = 'notification' | 'otp'

export async function sendSms(config: SmsConfig, phone: string, text: string, { kind = 'notification', timeout = 15_000 }: { kind?: SmsKind; timeout?: number } = {}): Promise<void> {
  const to = usPhone(phone)
  if (!to) throw new SmsSendError('Not a phone number', { invalid: true })
  let response: Response
  try {
    response = await fetch(new URL('/api/messaging/send', config.apiHost), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': config.apiKey },
      body: JSON.stringify({ sender_type: 'sms', sender_identifier: config.channelId, message_type: kind, message_data: { recipient: to, content: text, sender: config.from } }),
      signal: AbortSignal.timeout(timeout),
    })
  } catch {
    throw new SmsSendError('Could not reach Votel.')
  }
  if (response.ok) {
    // Votel may answer 200 and still not send (an opted-out number, no campaign).
    const body: unknown = await response.json().catch(() => ({}))
    const why = notSent(body)
    if (why) throw new SmsSendError(`Votel did not send the text: ${why}`, { invalid: true })
    // What Votel answered, by its field names and status only: never the text or the number.
    const top = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    console.info('Votel took a text', { fields: Object.keys(top), status: typeof top.status === 'string' ? top.status : undefined })
    return
  }
  const keyHint = response.status === 401 || response.status === 403 ? ' Check the Votel key.' : ''
  throw new SmsSendError(`Votel did not take the text (status ${response.status}).${keyHint}`, { invalid: INVALID.has(response.status) })
}

const settings = z
  .object({ provider_settings: z.object({ sms_channel_id: z.uuid().optional().catch(undefined), sms_from: z.string().optional().catch(undefined) }).catch({}) })
  .nullable()

/**
 * The business's texting: its number, with its own Votel key, else the project's (as its emails
 * do); undefined without a number or any key: then nothing goes out by text for it.
 */
export async function loadBusinessSms(asServer: SupabaseClient, businessId: string, apiHost: string, projectKey?: string): Promise<SmsConfig | undefined> {
  const [row, key] = await Promise.all([
    asServer.from('business_messaging').select('provider_settings').eq('business_id', businessId).maybeSingle(),
    asServer.rpc('business_secret', { p_business: businessId, p_kind: 'votel_api_key' }),
  ])
  if (row.error) throw new Error(`Reading the business's messaging failed: ${row.error.code}`)
  if (key.error) throw new Error(`Reading the business's key failed: ${key.error.code}`)
  const own = settings.parse(row.data)?.provider_settings
  const from = own?.sms_from && usPhone(own.sms_from)
  const apiKey = typeof key.data === 'string' ? key.data : projectKey
  return own?.sms_channel_id && from && apiKey ? { apiHost, apiKey, channelId: own.sms_channel_id, from } : undefined
}

const latest = z.array(z.object({ granted: z.boolean() }))

/** Whether the number's latest answer about order texts from the business is yes. No answer is no. */
export async function smsAllowed(asServer: SupabaseClient, businessId: string, phone: string): Promise<boolean> {
  const number = usPhone(phone)
  if (!number) return false
  const { data, error } = await asServer
    .from('sms_consents')
    .select('granted')
    .eq('business_id', businessId)
    .eq('phone', number)
    .eq('kind', 'orders')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
  if (error) throw new Error(`Reading the text consent failed: ${error.code}`)
  return latest.parse(data)[0]?.granted === true
}
