/**
 * Supabase Auth's "Send Email" hook: Auth calls this instead of sending email itself. It
 * checks the hook's signature and hands the code to the email provider. Adapted from the
 * proof of concept. Logs never contain the code, the recipient or a secret.
 */
import { Webhook } from 'npm:standardwebhooks@1.0.0'

import { createEmailSender, EmailSendError } from '../_shared/adapters/emailSender.ts'

interface HookPayload {
  user: { email: string }
  email_data: { token: string; email_action_type: string }
}

function failure(status: number, message: string): Response {
  return Response.json({ error: { http_code: status, message } }, { status })
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return failure(405, 'Method not allowed')

  const secret = Deno.env.get('SEND_EMAIL_HOOK_SECRET')
  if (!secret) {
    console.error('send-email: the SEND_EMAIL_HOOK_SECRET secret is not set')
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
  try {
    await createEmailSender((name) => Deno.env.get(name)).sendSignInCode(payload.user.email, token)
  } catch (error) {
    console.error(`send-email: "${action}" failed: ${error instanceof EmailSendError ? error.message : 'unexpected error'}`)
    return failure(500, 'The sign-in email could not be sent')
  }
  console.log(`send-email: sent a code for "${action}"`)
  return Response.json({})
})
