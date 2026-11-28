/** The notification worker. Only the database's clock may call it, with the secret the database made. */
import { createClient } from '@supabase/supabase-js'

import { createEmailSender } from '../_shared/adapters/emailSender.ts'
import { createNotifyStore } from '../_shared/adapters/notifyStore.ts'
import { emailWords } from '../_shared/core/notificationWords.ts'
import { projectKey } from '../_shared/server.ts'
import { runNotifyWorker, UndeliverableError } from '../_shared/use-cases/notifyWorker.ts'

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

    const email = createEmailSender((name) => Deno.env.get(name))
    const { made, sent, failed, problems } = await runNotifyWorker({
      store: createNotifyStore(asServer),
      senders: {
        email: async ({ address, language, payload }) => {
          if (!address) throw new UndeliverableError('No email address')
          await email.sendNotification(address, { ...payload, ...emailWords[language] })
        },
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
