/**
 * The order use cases over HTTP, for the person signed in: `{ action, input }` in, `{ result }`
 * or `{ error: { code } }` out. Each use case decides whether it is the chef's or the office's. Logs never hold an order, a name or an address.
 */
import { createClient } from '@supabase/supabase-js'

import { createChefOrderStore } from '../_shared/adapters/chefOrderStore.ts'
import { type Refusal, RefusedError } from '../_shared/core/orderInput.ts'
import { createOfficeOrderStore } from '../_shared/adapters/officeOrderStore.ts'
import { askToCancel, changeOrder, submitOrder } from '../_shared/use-cases/chefOrders.ts'
import { addLine, answerCancel, confirmOrder, editLine, moveDelivery, saveDeliveryTimes, undoConfirm } from '../_shared/use-cases/officeOrders.ts'

const chefActions = { submitOrder, changeOrder, askToCancel }
const officeActions = { editLine, addLine, answerCancel, moveDelivery, confirmOrder, undoConfirm, saveDeliveryTimes }

const statuses: Record<Refusal, number> = {
  not_signed_in: 401,
  invalid: 400,
  not_allowed: 403,
  stale: 409,
  closed: 409,
  invoiced: 409,
  not_invoiceable: 409,
  undo_expired: 409,
  failed: 500,
}

// Any of the businesses' own addresses may call it: the person's token decides, not the page.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function refuse(code: Refusal): Response {
  return Response.json({ error: { code } }, { status: statuses[code], headers: cors })
}

/** The default key of the set Supabase provides, or the one from before the sets. */
function projectKey(set: string, single: string): string {
  const keys = Deno.env.get(set)
  const key: unknown = keys ? JSON.parse(keys).default : Deno.env.get(single)
  if (typeof key !== 'string' || !key) throw new Error(`${set} is not set`)
  return key
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (request.method !== 'POST') return refuse('invalid')
  const requestId = crypto.randomUUID()
  let action = 'unknown'
  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
    if (!token) return refuse('not_signed_in')
    const url = Deno.env.get('SUPABASE_URL')
    if (!url) throw new Error('SUPABASE_URL is not set')
    const auth = { persistSession: false, autoRefreshToken: false }
    const asPerson = createClient(url, projectKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { global: { headers: { Authorization: `Bearer ${token}` } }, auth })
    // A token that is not one at all makes getClaims throw instead of answering.
    const claims = await asPerson.auth.getClaims(token).then(({ data }) => data?.claims, () => undefined)
    if (claims?.role !== 'authenticated' || !claims.sub) return refuse('not_signed_in')
    const asServer = createClient(url, projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth })

    const body: unknown = await request.json().catch(() => undefined)
    if (typeof body !== 'object' || body === null || !('action' in body) || typeof body.action !== 'string') return refuse('invalid')
    const input = 'input' in body ? body.input : undefined
    const now = new Date().toISOString()
    const person = { asPerson, asServer, userId: claims.sub, via: 'portal' }
    let result: unknown
    if (Object.hasOwn(chefActions, body.action)) {
      action = body.action
      result = await chefActions[action as keyof typeof chefActions](createChefOrderStore(person), input, now)
    } else if (Object.hasOwn(officeActions, body.action)) {
      action = body.action
      result = await officeActions[action as keyof typeof officeActions](createOfficeOrderStore(person), input, now)
    } else return refuse('invalid')
    console.log(`orders: ${action} done (${requestId})`)
    return Response.json({ result }, { headers: cors })
  } catch (error) {
    if (error instanceof RefusedError) {
      console.warn(`orders: ${action} refused, ${error.refusal} (${requestId})`)
      return refuse(error.refusal)
    }
    console.error(`orders: ${action} failed (${requestId}): ${error instanceof Error ? error.message : 'unknown'}`)
    return refuse('failed')
  }
})
