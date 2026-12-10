/**
 * Signing in by text, in Supabase: the choice kept for a few minutes (`sign_in_choices`), and what
 * the Send Email hook needs to text a code: the person's phone and language at the business, the
 * business's name and address, and its texting number. Server key only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import type { Language } from '../core/notifications.ts'
import type { CodeDelivery, SignInChoiceStore } from '../use-cases/signInByText.ts'
import { loadAppHost } from './messagingStore.ts'
import { loadBusinessSms, sendSms } from './smsSender.ts'

const businessRow = z.object({ businesses: z.object({ id: z.string(), name: z.string() }).nullable() }).nullable()

export function createSignInChoiceStore(asServer: SupabaseClient): SignInChoiceStore {
  return {
    async businessAt(host) {
      const { data, error } = await asServer.from('business_domains').select('businesses (id, name)').eq('host', host).maybeSingle()
      if (error) throw new Error(`Reading the business failed: ${error.code}`)
      return businessRow.parse(data)?.businesses ?? undefined
    },
    async keep(businessId, email, until) {
      // Choices past their time go as new ones come, so the table stays small.
      const old = await asServer.from('sign_in_choices').delete().lt('until', new Date().toISOString())
      if (old.error) throw new Error(`Clearing old sign-in choices failed: ${old.error.code}`)
      const { error } = await asServer.from('sign_in_choices').upsert({ business_id: businessId, email, until: until.toISOString() }, { onConflict: 'business_id,email' })
      if (error) throw new Error(`Keeping the sign-in choice failed: ${error.code}`)
    },
    async drop(businessId, email) {
      const { error } = await asServer.from('sign_in_choices').delete().eq('business_id', businessId).eq('email', email)
      if (error) throw new Error(`Forgetting the sign-in choice failed: ${error.code}`)
    },
  }
}

const taken = z.array(z.object({ business_id: z.string(), until: z.string() }))
const personRow = z.object({ phone: z.string().nullable(), language: z.enum(['en', 'es']), businesses: z.object({ name: z.string() }) }).nullable()

/** What the hook needs to text a code, for `deliverSignInCode`; `sendEmail` is the hook's own. */
export function codeDeliveryOf(asServer: SupabaseClient, votel: { apiHost?: string; projectKey?: string }, sendEmail: () => Promise<void>): CodeDelivery {
  return {
    async takeChoice(email) {
      const { data, error } = await asServer.from('sign_in_choices').delete().eq('email', email).gt('until', new Date().toISOString()).select('business_id, until')
      if (error) throw new Error(`Reading the sign-in choice failed: ${error.code}`)
      // Chosen at two businesses' pages: the latest choice.
      return taken.parse(data).sort((a, b) => Date.parse(b.until) - Date.parse(a.until))[0]?.business_id
    },
    async person(businessId, userId) {
      const { data, error } = await asServer
        .from('memberships')
        .select('phone, language, businesses (name)')
        .eq('business_id', businessId)
        .eq('user_id', userId)
        .is('removed_at', null)
        .order('created_at')
        .limit(1)
        .maybeSingle()
      if (error) throw new Error(`Reading the person failed: ${error.code}`)
      const row = personRow.parse(data)
      if (!row) return undefined
      const host = await loadAppHost(asServer, businessId)
      return { ...(row.phone ? { phone: row.phone } : {}), language: row.language as Language, business: row.businesses.name, ...(host ? { host } : {}) }
    },
    async sendText(businessId, phone, text) {
      if (!votel.apiHost) return false
      const config = await loadBusinessSms(asServer, businessId, votel.apiHost, votel.projectKey)
      if (!config) return false
      await sendSms(config, phone, text, { kind: 'otp' })
      return true
    },
    sendEmail,
  }
}
