/**
 * The sign-in page's one action before a code is asked for: keeping whether the next code for an
 * address goes by text or by email, for the business whose address the page is on
 * (use-cases/signInByText.ts). Anyone may call it, before signing in. It answers the same for any
 * address, so it tells nobody who has an account. Supabase Auth limits how often codes are sent.
 */
import { createClient } from '@supabase/supabase-js'

import { createSignInChoiceStore } from '../_shared/adapters/signInChoiceStore.ts'
import { RefusedError } from '../_shared/core/orderInput.ts'
import { projectKey, reportProblem } from '../_shared/server.ts'
import { chooseSignInWay } from '../_shared/use-cases/signInByText.ts'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const statuses: Record<string, number> = { invalid: 400, not_allowed: 404 }

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  if (request.method !== 'POST') return Response.json({ error: { code: 'invalid' } }, { status: 400, headers })
  try {
    const url = Deno.env.get('SUPABASE_URL')
    if (!url) throw new Error('SUPABASE_URL is not set')
    const asServer = createClient(url, projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
    const result = await chooseSignInWay(createSignInChoiceStore(asServer), await request.json().catch(() => undefined))
    return Response.json({ result }, { headers })
  } catch (error) {
    if (error instanceof RefusedError && error.refusal in statuses) {
      console.warn(`sign-in: choice refused, ${error.refusal}`)
      return Response.json({ error: { code: error.refusal } }, { status: statuses[error.refusal], headers })
    }
    console.error(`sign-in: choice failed: ${error instanceof Error ? error.message : 'unknown'}`)
    await reportProblem({ fn: 'sign-in', what: 'choice failed', error })
    return Response.json({ error: { code: 'failed' } }, { status: 500, headers })
  }
})
