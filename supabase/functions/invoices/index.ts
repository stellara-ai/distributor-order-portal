/** The invoice worker. Only the database's clock may call it, with the secret the database made. */
import { createClient } from '@supabase/supabase-js'

import { businessEmailSenders } from '../_shared/adapters/messagingStore.ts'
import { createWorkerStore } from '../_shared/adapters/workerStore.ts'
import { drawInvoice } from '../_shared/core/invoicePdf.ts'
import { projectKey, reportProblem, reportProblems } from '../_shared/server.ts'
import { runInvoiceWorker } from '../_shared/use-cases/invoiceWorker.ts'

Deno.serve(async (request) => {
  const secret = request.headers.get('x-worker-secret')
  if (request.method !== 'POST' || !secret) return new Response(null, { status: 401 })
  try {
    const url = Deno.env.get('SUPABASE_URL')
    if (!url) throw new Error('SUPABASE_URL is not set')
    const asServer = createClient(url, projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: known, error } = await asServer.rpc('is_invoice_worker', { p_secret: secret })
    if (error) throw new Error(`Checking the caller failed: ${error.code}`)
    if (known !== true) return new Response(null, { status: 401 })

    // Each business's invoices go to its printers with its own sender and key, else the project's.
    const emails = businessEmailSenders(asServer, (name) => Deno.env.get(name))
    const { issued, kept, printed, problems } = await runInvoiceWorker({
      store: createWorkerStore(asServer),
      emailFor: emails.forBusiness,
      draw: drawInvoice,
    })
    for (const problem of problems) console.error(`invoices: ${problem}`)
    await reportProblems('invoices', problems)
    if (issued + kept + printed > 0) console.log(`invoices: issued ${issued}, PDFs ${kept}, printed ${printed}`)
    return Response.json({ issued, kept, printed, problems: problems.length })
  } catch (error) {
    console.error(`invoices: ${error instanceof Error ? error.message : 'unknown'}`)
    await reportProblem({ fn: 'invoices', what: 'run failed', error })
    return new Response(null, { status: 500 })
  }
})
