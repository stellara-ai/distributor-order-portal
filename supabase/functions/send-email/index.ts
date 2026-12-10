/**
 * Supabase Auth's "Send Email" hook: Auth calls this instead of sending email itself. It
 * checks the hook's signature and hands the code to the email provider, or texts a sign-in code
 * when the person chose "Text me a code" (use-cases/signInByText.ts), emailing it when the text
 * cannot go. Adapted from the proof of concept. Logs never contain the code, the recipient or a
 * secret.
 */
import { createClient } from '@supabase/supabase-js'
import { Webhook } from 'npm:standardwebhooks@1.0.0'

import { createEmailSender, EmailSendError, type EmailSender } from '../_shared/adapters/emailSender.ts'
import { businessEmailSenders, businessOfPerson } from '../_shared/adapters/messagingStore.ts'
import { codeDeliveryOf } from '../_shared/adapters/signInChoiceStore.ts'
import { projectKey, reportProblem } from '../_shared/server.ts'
import { deliverSignInCode } from '../_shared/use-cases/signInByText.ts'

interface HookPayload {
  user: { id: string; email: string }
  email_data: { token: string; email_action_type: string }
}

const readEnv = (name: string) => Deno.env.get(name)

/** The codes that sign someone in: only these may go by text. */
const SIGN_IN_ACTIONS = new Set(['magiclink', 'email'])

function serverClient() {
  const url = Deno.env.get('SUPABASE_URL')
  if (!url) throw new Error('SUPABASE_URL is not set')
  return createClient(url, projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
}

/**
 * The sender of the business the person belongs to, so the code comes from that business's own
 * address; the project's when they belong to none, or when their business cannot be read (a
 * sign-in code must not wait on it).
 */
async function senderFor(userId: string): Promise<EmailSender> {
  try {
    const asServer = serverClient()
    const business = await businessOfPerson(asServer, userId)
    if (business) return await businessEmailSenders(asServer, readEnv).forBusiness(business)
  } catch (error) {
    console.error(`send-email: using the project's sender: ${error instanceof Error ? error.message : 'unknown'}`)
    await reportProblem({ fn: 'send-email', what: "business sender unavailable", error })
  }
  return createEmailSender(readEnv)
}

function failure(status: number, message: string): Response {
  return Response.json({ error: { http_code: status, message } }, { status })
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return failure(405, 'Method not allowed')

  const secret = Deno.env.get('SEND_EMAIL_HOOK_SECRET')
  if (!secret) {
    console.error('send-email: the SEND_EMAIL_HOOK_SECRET secret is not set')
    await reportProblem({ fn: 'send-email', what: 'hook secret missing' })
    return failure(500, 'The email hook is not configured')
  }

  const body = await request.text()
  let payload: HookPayload
  try {
    payload = new Webhook(secret.replace('v1,whsec_', '')).verify(body, Object.fromEntries(request.headers)) as HookPayload
  } catch {
    console.warn('send-email: refused a request without a valid signature')
    return failure(401, 'Invalid hook signature')
  }

  const { token, email_action_type: action } = payload.email_data
  if (!token) {
    console.log(`send-email: "${action}" carries no code, nothing sent`)
    return Response.json({})
  }
  const email = async () => (await senderFor(payload.user.id)).sendSignInCode(payload.user.email, token)
  let sentBy: 'text' | 'email' = 'email'
  try {
    if (SIGN_IN_ACTIONS.has(action)) {
      const votel = { apiHost: readEnv('VOTEL_API_HOST'), projectKey: readEnv('VOTEL_API_KEY') }
      sentBy = await deliverSignInCode(codeDeliveryOf(serverClient(), votel, email), { userId: payload.user.id, email: payload.user.email, code: token })
    } else await email()
  } catch (error) {
    console.error(`send-email: "${action}" failed: ${error instanceof EmailSendError ? error.message : 'unexpected error'}`)
    // Only the sender's own words: anything else might hold the code.
    await reportProblem({ fn: 'send-email', what: 'sign-in code not sent', error: new Error(error instanceof EmailSendError ? error.message : 'unexpected error'), tags: { action } })
    return failure(500, 'The sign-in email could not be sent')
  }
  console.log(`send-email: sent a code for "${action}" by ${sentBy}`)
  return Response.json({})
})
