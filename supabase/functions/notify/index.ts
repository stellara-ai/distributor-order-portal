/** The notification worker. Only the database's clock may call it, with the secret the database made. */
import { createClient } from '@supabase/supabase-js'

import { createBusinessEmailSenders } from '../_shared/adapters/emailSender.ts'
import { loadAppHost, loadBusinessEmail } from '../_shared/adapters/messagingStore.ts'
import { createNotifyStore } from '../_shared/adapters/notifyStore.ts'
import { createPushTools } from '../_shared/adapters/pushStore.ts'
import { emailWords } from '../_shared/core/notificationWords.ts'
import { projectKey } from '../_shared/server.ts'
import { runNotifyWorker, UndeliverableError } from '../_shared/use-cases/notifyWorker.ts'
import { pushToPerson } from '../_shared/use-cases/pushDevices.ts'

Deno.serve(async (request) => {
  const secret = request.headers.get('x-worker-secret')
  if (request.method !== 'POST' || !secret) return new Response(null, { status: 401 })
  try {
    const url = Deno.env.get('SUPABASE_URL')
    if (!url) throw new Error('SUPABASE_URL is not set')
    const asServer = createClient(url, projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
    // The same secret the invoice worker is called with.
    const { data: known, error } = await asServer.rpc('is_invoice_worker', { p_secret: secret })
    if (error) throw new Error(`Checking the caller failed: ${error.code}`)
    if (known !== true) return new Response(null, { status: 401 })

    // Each business's emails go out with its own sender and key, else the project's.
    const emails = createBusinessEmailSenders((businessId) => loadBusinessEmail(asServer, businessId), (name) => Deno.env.get(name))
    // App alerts, once the app's alert keys are set (scripts/set-push-keys.sh). Signed for the business's own address.
    const publicKey = Deno.env.get('PUSH_PUBLIC_KEY')
    const privateKey = Deno.env.get('PUSH_PRIVATE_KEY')
    const push =
      publicKey && privateKey
        ? async ({ businessId, membershipId, payload }: { businessId: string; membershipId: string | null; payload: { title: string; body: string; link?: string } }) => {
            const host = await loadAppHost(asServer, businessId)
            await pushToPerson(createPushTools(asServer, { publicKey, privateKey }, host ? `https://${host}` : url), membershipId, payload)
          }
        : undefined
    const { made, sent, failed, problems } = await runNotifyWorker({
      store: createNotifyStore(asServer),
      senders: {
        email: async ({ businessId, address, language, payload }) => {
          if (!address) throw new UndeliverableError('No email address')
          await (await emails.forBusiness(businessId)).sendNotification(address, { ...payload, ...emailWords[language] })
        },
        ...(push ? { push } : {}),
      },
    })
    for (const problem of problems) console.error(`notify: ${problem}`)
    if (made + sent + failed > 0) console.log(`notify: made ${made}, sent ${sent}, failed ${failed}`)
    return Response.json({ made, sent, failed, problems: problems.length })
  } catch (error) {
    console.error(`notify: ${error instanceof Error ? error.message : 'unknown'}`)
    return new Response(null, { status: 500 })
  }
})
