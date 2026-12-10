/** What every function called by signed-in people does the same way: who is calling, and how it answers. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { createCheckIn, createErrorReport } from './adapters/errorReport.ts'
import { type Refusal, RefusedError } from './core/orderInput.ts'

/** Tells Sentry what failed, once SENTRY_DSN is set; a staging project unless SENTRY_ENVIRONMENT says otherwise. */
const tracker = { dsn: Deno.env.get('SENTRY_DSN'), environment: Deno.env.get('SENTRY_ENVIRONMENT') ?? 'staging' }
export const reportProblem = createErrorReport(tracker)
/** Tells Sentry a worker's run happened, so runs that stop are noticed. */
export const checkIn = createCheckIn(tracker)

/** A worker's problems, each `step: what happened`, reported as one issue per step. */
export async function reportProblems(fn: string, problems: readonly string[]): Promise<void> {
  await Promise.all(problems.map((problem) => {
    const split = problem.indexOf(': ')
    return reportProblem({ fn, what: split > 0 ? problem.slice(0, split) : 'problem', error: new Error(split > 0 ? problem.slice(split + 2) : problem) })
  }))
}

const statuses: Record<Refusal, number> = {
  not_signed_in: 401,
  invalid: 400,
  not_allowed: 403,
  stale: 409,
  closed: 409,
  invoiced: 409,
  not_invoiceable: 409,
  undo_expired: 409,
  not_issued: 409,
  number_used: 409,
  last_office_member: 409,
  last_manager: 409,
  in_use: 409,
  needs_confirmation: 409,
  role_kind: 409,
  drives_route: 409,
  too_many: 429,
  failed: 500,
}

// Any of the businesses' own addresses may call: the person's token decides, not the page.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export interface Caller {
  /** Reads with the person's own rights. */
  asPerson: SupabaseClient
  asServer: SupabaseClient
  userId: string
  via: string
}

export type Action = (caller: Caller, input: unknown) => Promise<unknown>

function refuse(code: Refusal): Response {
  return Response.json({ error: { code } }, { status: statuses[code], headers: cors })
}

/** The default key of the set Supabase provides, or the one from before the sets. */
export function projectKey(set: string, single: string): string {
  const keys = Deno.env.get(set)
  const key: unknown = keys ? JSON.parse(keys).default : Deno.env.get(single)
  if (typeof key !== 'string' || !key) throw new Error(`${set} is not set`)
  return key
}

async function callerOf(request: Request): Promise<Caller> {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  if (!token) throw new RefusedError('not_signed_in')
  const url = Deno.env.get('SUPABASE_URL')
  if (!url) throw new Error('SUPABASE_URL is not set')
  const auth = { persistSession: false, autoRefreshToken: false }
  const asPerson = createClient(url, projectKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { global: { headers: { Authorization: `Bearer ${token}` } }, auth })
  // A token that is not one at all makes getClaims throw instead of answering.
  const claims = await asPerson.auth.getClaims(token).then(({ data }) => data?.claims, () => undefined)
  if (claims?.role !== 'authenticated' || !claims.sub) throw new RefusedError('not_signed_in')
  return { asPerson, asServer: createClient(url, projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth }), userId: claims.sub, via: 'portal' }
}

/**
 * Serves a function's use cases: `{ action, input }` in, `{ result }` or `{ error: { code } }`
 * out. Logs never hold an order, a name or an address.
 */
export function serveUseCases(name: string, actions: Record<string, Action>): void {
  Deno.serve(async (request) => {
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (request.method !== 'POST') return refuse('invalid')
    const requestId = crypto.randomUUID()
    let action = 'unknown'
    try {
      const caller = await callerOf(request)
      const body: unknown = await request.json().catch(() => undefined)
      if (typeof body !== 'object' || body === null || !('action' in body) || typeof body.action !== 'string') return refuse('invalid')
      const run = Object.hasOwn(actions, body.action) ? actions[body.action] : undefined
      if (!run) return refuse('invalid')
      action = body.action
      const result = await run(caller, 'input' in body ? body.input : undefined)
      console.log(`${name}: ${action} done (${requestId})`)
      return Response.json({ result }, { headers: cors })
    } catch (error) {
      if (error instanceof RefusedError) {
        console.warn(`${name}: ${action} refused, ${error.refusal} (${requestId})`)
        return refuse(error.refusal)
      }
      console.error(`${name}: ${action} failed (${requestId}): ${error instanceof Error ? error.message : 'unknown'}`)
      await reportProblem({ fn: name, what: `${action} failed`, error, tags: { action, request_id: requestId } })
      return refuse('failed')
    }
  })
}
