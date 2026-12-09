/**
 * The public text-message opt-in page's one action: keeping the boxes a person ticked, for the
 * business whose address the page is on. Anyone may call it, before signing in; it takes nothing but
 * a phone number and the ticked boxes, and a phone may answer at most 10 times a day.
 */
import { createClient } from '@supabase/supabase-js'

import { createPublicConsentStore } from '../_shared/adapters/smsConsentStore.ts'
import { RefusedError } from '../_shared/core/orderInput.ts'
import { projectKey, reportProblem } from '../_shared/server.ts'
import { optIn } from '../_shared/use-cases/smsConsent.ts'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const statuses: Record<string, number> = { invalid: 400, not_allowed: 404, too_many: 429 }

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  if (request.method !== 'POST') return Response.json({ error: { code: 'invalid' } }, { status: 400, headers })
  try {
    const url = Deno.env.get('SUPABASE_URL')
    if (!url) throw new Error('SUPABASE_URL is not set')
    const asServer = createClient(url, projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
    const result = await optIn(createPublicConsentStore(asServer), await request.json().catch(() => undefined))
    console.log('consent: optIn done')
    return Response.json({ result }, { headers })
  } catch (error) {
    if (error instanceof RefusedError && error.refusal in statuses) {
      console.warn(`consent: optIn refused, ${error.refusal}`)
      return Response.json({ error: { code: error.refusal } }, { status: statuses[error.refusal], headers })
    }
    console.error(`consent: optIn failed: ${error instanceof Error ? error.message : 'unknown'}`)
    await reportProblem({ fn: 'consent', what: 'optIn failed', error })
    return Response.json({ error: { code: 'failed' } }, { status: 500, headers })
  }
})
