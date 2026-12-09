/** The notification worker. Only the database's clock may call it, with the secret the database made. */
import { createClient } from '@supabase/supabase-js'

import { businessEmailSenders, loadAppHost } from '../_shared/adapters/messagingStore.ts'
import { createNotifyStore, signedCopyLink } from '../_shared/adapters/notifyStore.ts'
import { createPushTools } from '../_shared/adapters/pushStore.ts'
import { createScheduledSendStore } from '../_shared/adapters/scheduledSendStore.ts'
import { loadBusinessSms, sendSms, type SmsConfig, SmsSendError, smsAllowed } from '../_shared/adapters/smsSender.ts'
import { loadBusinessWhatsApp, sendWhatsApp, type WhatsAppConfig, WhatsAppSendError } from '../_shared/adapters/whatsappSender.ts'
import { emailWordsFor } from '../_shared/core/notificationWords.ts'
import { smsText } from '../_shared/core/sms.ts'
import { checkIn, projectKey, reportProblem, reportProblems } from '../_shared/server.ts'
import { runNotifyWorker, UndeliverableError } from '../_shared/use-cases/notifyWorker.ts'
import { pushToPerson } from '../_shared/use-cases/pushDevices.ts'

// pg_cron's 'send-notifications' job (UTC). Five missed or failed minutes in a row and Sentry emails the owner.
const monitor = { slug: 'notify-worker', crontab: '* * * * *', missedAfter: 5 }

Deno.serve(async (request) => {
  const started = performance.now()
  const seconds = () => (performance.now() - started) / 1000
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
    const emails = businessEmailSenders(asServer, (name) => Deno.env.get(name))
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
    // Each business's name, read once per run: the footer of an email to someone with no account names it.
    const names = new Map<string, Promise<string>>()
    const nameOf = (businessId: string) => {
      if (!names.has(businessId)) {
        names.set(businessId, (async () => {
          const { data, error: failed } = await asServer.from('businesses').select('name').eq('id', businessId).single()
          if (failed || typeof data?.name !== 'string') throw new Error(`Reading the business's name failed: ${failed?.code ?? 'none'}`)
          return data.name
        })())
      }
      return names.get(businessId) as Promise<string>
    }
    // WhatsApp through each business's own channel in Votel, once it has one.
    const apiHost = Deno.env.get('VOTEL_API_HOST')
    const whatsappOf = new Map<string, Promise<WhatsAppConfig | undefined>>()
    const whatsapp = apiHost
      ? async ({ businessId, address, payload }: { businessId: string; address: string | null; payload: { whatsapp?: Parameters<typeof sendWhatsApp>[2] } }) => {
          if (!address) throw new UndeliverableError('No phone number')
          if (!payload.whatsapp) throw new UndeliverableError('No WhatsApp template for this notice')
          if (!whatsappOf.has(businessId)) whatsappOf.set(businessId, loadBusinessWhatsApp(asServer, businessId, apiHost, Deno.env.get('VOTEL_API_KEY')))
          const config = await whatsappOf.get(businessId)
          if (!config) throw new UndeliverableError('The business has no WhatsApp channel')
          try {
            await sendWhatsApp(config, address, payload.whatsapp)
          } catch (error) {
            if (error instanceof WhatsAppSendError && error.invalid) throw new UndeliverableError(error.message)
            throw error
          }
        }
      : undefined
    // Texts from each business's own registered number, only to numbers that said yes to order texts.
    const smsOf = new Map<string, Promise<SmsConfig | undefined>>()
    const sms = apiHost
      ? async ({ businessId, address, language, payload }: { businessId: string; address: string | null; language: 'en' | 'es'; payload: { title: string; link?: string } }) => {
          if (!address) throw new UndeliverableError('No phone number')
          if (!smsOf.has(businessId)) smsOf.set(businessId, loadBusinessSms(asServer, businessId, apiHost, Deno.env.get('VOTEL_API_KEY')))
          const config = await smsOf.get(businessId)
          if (!config) throw new UndeliverableError('The business has no texting number')
          if (!(await smsAllowed(asServer, businessId, address))) throw new UndeliverableError('No yes to order texts for this number')
          try {
            await sendSms(config, address, smsText({ business: await nameOf(businessId), title: payload.title, ...(payload.link ? { link: payload.link } : {}), language }))
          } catch (error) {
            if (error instanceof SmsSendError && error.invalid) throw new UndeliverableError(error.message)
            throw error
          }
        }
      : undefined
    const { made, sent, failed, problems, gaveUp } = await runNotifyWorker({
      store: createNotifyStore(asServer),
      sends: createScheduledSendStore(asServer),
      senders: {
        email: async ({ businessId, membershipId, address, language, payload, attempts }) => {
          if (!address) throw new UndeliverableError('No email address')
          // The signed copy is drawn just after the signature: wait for it a few tries, then send without it.
          const attachment = payload.attachment ? await signedCopyLink(asServer, businessId, payload.attachment.delivery) : undefined
          if (payload.attachment && !attachment && attempts < 3) throw new Error('The signed copy is not ready yet')
          const words = emailWordsFor(language, membershipId ? undefined : { business: await nameOf(businessId) })
          await (await emails.forBusiness(businessId)).sendNotification(address, { ...payload, ...words, ...(payload.open ? { open: payload.open } : {}), ...(attachment ? { attachment } : {}) })
        },
        ...(push ? { push } : {}),
        ...(whatsapp ? { whatsapp } : {}),
        ...(sms ? { sms } : {}),
      },
    })
    for (const problem of problems) console.error(`notify: ${problem}`)
    // A send that failed is tried again later: only one that used its last try is reported.
    await reportProblems('notify', [...problems.filter((problem) => !problem.startsWith('message: ')), ...gaveUp.map((send) => `gave up ${send}`)])
    if (made + sent + failed > 0) console.log(`notify: made ${made}, sent ${sent}, failed ${failed}`)
    await checkIn(monitor, 'ok', seconds())
    return Response.json({ made, sent, failed, problems: problems.length })
  } catch (error) {
    console.error(`notify: ${error instanceof Error ? error.message : 'unknown'}`)
    await Promise.all([reportProblem({ fn: 'notify', what: 'run failed', error }), checkIn(monitor, 'error', seconds())])
    return new Response(null, { status: 500 })
  }
})
