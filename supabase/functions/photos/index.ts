/**
 * The product photo worker. Called two ways, neither with a person's token:
 *   - by the business's photo generator, with a generated photo for a request it was given: trusted
 *     only for a request id the server issued, still waiting, used once;
 *   - by the database's clock, with the database's own secret, to tell people whose request failed.
 */
import { createClient } from '@supabase/supabase-js'

import { createPhotoWorker } from '../_shared/adapters/photoStore.ts'
import { projectKey, reportProblem } from '../_shared/server.ts'
import { receiveGeneratedPhoto, sweepPhotoRequests } from '../_shared/use-cases/productPhotos.ts'

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  try {
    const url = Deno.env.get('SUPABASE_URL')
    if (!url) throw new Error('SUPABASE_URL is not set')
    const key = projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
    const asServer = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const worker = createPhotoWorker(asServer, { url, key })

    const secret = request.headers.get('x-worker-secret')
    if (secret) {
      const { data: known, error } = await asServer.rpc('is_invoice_worker', { p_secret: secret })
      if (error) throw new Error(`Checking the caller failed: ${error.code}`)
      if (known !== true) return new Response(null, { status: 401 })
      const told = await sweepPhotoRequests(worker)
      if (told > 0) console.log(`photos: told of ${told} failed`)
      return Response.json({ told })
    }

    const body: unknown = await request.json().catch(() => undefined)
    const outcome = await receiveGeneratedPhoto(worker, body)
    console.log(`photos: ${outcome}`)
    // The generator is answered the same whatever came of it, so a guess learns nothing.
    return Response.json({ received: true })
  } catch (error) {
    console.error(`photos: ${error instanceof Error ? error.message : 'unknown'}`)
    await reportProblem({ fn: 'photos', what: 'photo failed', error })
    return new Response(null, { status: 500 })
  }
})
