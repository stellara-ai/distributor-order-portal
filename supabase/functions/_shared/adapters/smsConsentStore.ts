/**
 * Text-message consent in Supabase. Only the server writes it, through `record_sms_consent`, which
 * keeps every answer and refuses more than 10 a day for one phone.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { smsConsentKinds } from '../core/smsConsent.ts'
import type { ConsentAnswer, MyConsentStore, PublicConsentStore } from '../use-cases/smsConsent.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const businessRow = z.object({ businesses: z.object({ id: z.string(), name: z.string() }).nullable() }).nullable()
const meRows = z.array(z.object({ id: z.string(), business_id: z.string(), phone: z.string().nullable(), businesses: z.object({ name: z.string() }) }))
const latestRows = z.array(z.object({ phone: z.string(), kind: z.enum(smsConsentKinds), granted: z.boolean() }))

async function recordOne(asServer: SupabaseClient, businessId: string, answer: ConsentAnswer, source: 'opt_in_page' | 'app', membershipId?: string) {
  const { error } = await asServer.rpc('record_sms_consent', {
    p_business: businessId,
    p_phone: answer.phone,
    p_kind: answer.kind,
    p_granted: answer.granted,
    p_wording: answer.wording,
    p_language: answer.language,
    p_source: source,
    p_membership: membershipId ?? null,
  })
  savedBy('Keeping the consent', { data: null, error })
}

export function createPublicConsentStore(asServer: SupabaseClient): PublicConsentStore {
  return {
    async businessAt(host) {
      const row = rowsOf('the business', businessRow, await asServer.from('business_domains').select('businesses (id, name)').eq('host', host).maybeSingle())
      return row?.businesses ?? undefined
    },
    async record(businessId, answers) {
      for (const answer of answers) await recordOne(asServer, businessId, answer, 'opt_in_page')
    },
  }
}

export function createMyConsentStore({ asServer, userId }: { asServer: SupabaseClient; userId: string }): MyConsentStore {
  return {
    async me() {
      // One business per person for now, so the first membership.
      const [mine] = rowsOf('the membership', meRows, await asServer.from('memberships').select('id, business_id, phone, businesses (name)').eq('user_id', userId).is('removed_at', null).order('created_at').limit(1))
      return mine ? { membershipId: mine.id, businessId: mine.business_id, businessName: mine.businesses.name, phone: mine.phone ?? undefined } : undefined
    },
    async latest(membershipId) {
      const rows = rowsOf('the consents', latestRows, await asServer.from('sms_consents').select('phone, kind, granted').eq('membership_id', membershipId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50))
      // The newest answer of each kind for each phone; the newest phone first.
      return rows.filter((row, index) => rows.findIndex((other) => other.phone === row.phone && other.kind === row.kind) === index)
    },
    async record(me, answer) {
      await recordOne(asServer, me.businessId, answer, 'app', me.membershipId)
    },
    async setPhone(membershipId, phone) {
      const { error } = await asServer.from('memberships').update({ phone }).eq('id', membershipId).eq('user_id', userId)
      if (error) throw new Error(`Saving the phone failed: ${error.code}`)
    },
  }
}
