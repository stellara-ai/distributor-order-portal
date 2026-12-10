/**
 * Supabase Auth's "Send Email" hook: Auth calls this instead of sending email itself. It
 * checks the hook's signature and hands the code to the email provider, or texts a sign-in code
 * when the person chose "Text me a code" (use-cases/signInByText.ts), emailing it when the text
 * cannot go. A code that signs in comes with a link that signs in with a tap (core/signInLink.ts). Adapted from the proof of concept. Logs never contain the code, the recipient or a
 * secret.
 */
import { createClient } from '@supabase/supabase-js'
import { Webhook } from 'npm:standardwebhooks@1.0.0'

import { createEmailSender, EmailSendError, type EmailSender } from '../_shared/adapters/emailSender.ts'
import { businessEmailSenders, businessOfPerson, loadAppHost } from '../_shared/adapters/messagingStore.ts'
import { codeDeliveryOf } from '../_shared/adapters/signInChoiceStore.ts'
import { signInLink } from '../_shared/core/signInLink.ts'
import { projectKey, reportProblem } from '../_shared/server.ts'
import { deliverSignInCode } from '../_shared/use-cases/signInByText.ts'

interface HookPayload {
  user: { id: string; email: string }
  email_data: { token: string; token_hash?: string; email_action_type: string }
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
 * address, and that business's app address for the link that signs in with a tap; the project's
 * sender and no link when they belong to none, or when their business cannot be read (a sign-in
 * code must not wait on it).
 */
async function senderFor(userId: string): Promise<{ sender: EmailSender; host?: string }> {
  try {
    const asServer = serverClient()
    const business = await businessOfPerson(asServer, userId)
    if (business) {
      const [sender, host] = await Promise.all([businessEmailSenders(asServer, readEnv).forBusiness(business), loadAppHost(asServer, business)])
      return { sender, ...(host ? { host } : {}) }
    }
  } catch (error) {
    console.error(`send-email: using the project's sender: ${error instanceof Error ? error.message : 'unknown'}`)
    await reportProblem({ fn: 'send-email', what: "business sender unavailable", error })
  }
  return { sender: createEmailSender(readEnv) }
}

/** The link for this token at that address; none when either is missing or not one. */
function linkAt(host: string | undefined, tokenHash: string | undefined): string | undefined {
  try {
    return host && tokenHash ? signInLink(host, tokenHash) : undefined
  } catch {
    return undefined
  }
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

  const { token, token_hash: tokenHash, email_action_type: action } = payload.email_data
  if (!token) {
    console.log(`send-email: "${action}" carries no code, nothing sent`)
    return Response.json({})
  }
  // Only a code that signs someone in gets the link: the page signs in, it confirms nothing else.
  const signsIn = SIGN_IN_ACTIONS.has(action)
  const email = async () => {
    const { sender, host } = await senderFor(payload.user.id)
    await sender.sendSignInCode(payload.user.email, token, signsIn ? linkAt(host, tokenHash) : undefined)
  }
  let sentBy: 'text' | 'email' = 'email'
  try {
    if (signsIn) {
      const votel = { apiHost: readEnv('VOTEL_API_HOST'), projectKey: readEnv('VOTEL_API_KEY') }
      sentBy = await deliverSignInCode(codeDeliveryOf(serverClient(), votel, email), { userId: payload.user.id, email: payload.user.email, code: token, ...(tokenHash ? { tokenHash } : {}) })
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
