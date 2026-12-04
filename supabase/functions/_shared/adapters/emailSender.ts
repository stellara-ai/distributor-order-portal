/**
 * The only module that talks to an email provider. The functions depend on `EmailSender`,
 * so the provider (Votel) is replaced by editing this file. Adapted from the proof of concept.
 *
 * Nothing here logs, or puts in an error, a sign-in code, the API key or a recipient.
 */

export interface EmailSender {
  sendSignInCode(to: string, code: string): Promise<void>
  /** An email that is only the document, as a printer takes it. The link must open without signing in. */
  sendDocument(to: string, document: { subject: string; fileName: string; url: string }): Promise<void>
  /** A notification: its title as the subject, its text, and a button to the order when there is a link. */
  sendNotification(to: string, message: NotificationEmail): Promise<void>
}

export interface NotificationEmail {
  title: string
  body: string
  link?: string
  /** A document sent with it, fetched by the provider from this link (a signed invoice). */
  attachment?: { url: string; fileName: string }
  /** The words around it: the button's and why it came. */
  open: string
  why: string
}

export class EmailSendError extends Error {
  /**
   * The way the email was sent answered that it no longer exists (Votel's endpoint withdrawn, the
   * workflow deleted): nothing was sent, so the other way may be tried without sending it twice.
   */
  readonly routeGone: boolean

  constructor(message: string, { routeGone = false }: { routeGone?: boolean } = {}) {
    super(message)
    this.name = 'EmailSendError'
    this.routeGone = routeGone
  }
}

/** How a business's email goes out: straight through Votel's API, or through a Votel workflow. */
export type EmailRoute = 'api' | 'workflow'

/**
 * The answers that mean "this way of sending is gone", never "try again": not found, method not
 * allowed, gone. A timeout or a server error is not one of them: the email may have left.
 */
const GONE = new Set([404, 405, 410])

export interface VotelConfig {
  apiHost: string
  apiKey: string
  fromEmail: string
  fromName: string
  /** Where an answer goes: the sending address may have no inbox. */
  replyTo: string
}

const SEND_TIMEOUT_MS = 4000
/** The provider fetches the document before it answers. */
const DOCUMENT_TIMEOUT_MS = 20_000

// Who is signing in, and so their language, is not known yet: the email says it in both.
const signInWords = {
  subject: 'Your code · Su código',
  intro: ['Enter this code to sign in.', 'Escriba este código para entrar.'],
  expires: [
    'It works once and expires in one hour. If you did not ask for it, ignore this email.',
    'Sirve una vez y vence en una hora. Si no lo pidió, ignore este correo.',
  ],
}

function signInEmail(code: string): { subject: string; content: string } {
  const digits = code.replace(/[^0-9A-Za-z]/g, '')
  const paragraphs = (lines: string[], style: string) => lines.map((line) => `<p style="${style}">${line}</p>`).join('')
  return {
    subject: signInWords.subject,
    content: [
      '<div style="font-family:Arial,Helvetica,sans-serif;color:#1d1d1f;background-color:#ffffff;max-width:480px;margin:0 auto;padding:24px;">',
      paragraphs(signInWords.intro, 'font-size:16px;margin:0 0 4px;'),
      `<p style="font-size:34px;font-weight:bold;letter-spacing:6px;text-align:center;margin:24px 0;">${digits}</p>`,
      paragraphs(signInWords.expires, 'font-size:14px;color:#6e6e73;margin:0 0 4px;'),
      '</div>',
    ].join(''),
  }
}

const escape = (text: string) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

function notificationEmail({ title, body, link, open, why }: NotificationEmail): { subject: string; content: string } {
  const button = link && /^https:\/\//.test(link)
    ? `<p style="margin:24px 0;"><a href="${escape(link)}" style="display:inline-block;background-color:#1d1d1f;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px;">${escape(open)}</a></p>`
    : ''
  return {
    subject: title,
    content: [
      '<div style="font-family:Arial,Helvetica,sans-serif;color:#1d1d1f;background-color:#ffffff;max-width:480px;margin:0 auto;padding:24px;">',
      `<p style="font-size:18px;font-weight:bold;margin:0 0 8px;">${escape(title)}</p>`,
      `<p style="font-size:16px;margin:0;white-space:pre-line;">${escape(body)}</p>`,
      button,
      `<p style="font-size:13px;color:#6e6e73;margin:24px 0 0;">${escape(why)}</p>`,
      '</div>',
    ].join(''),
  }
}

/** One email, built whole by the app, ready for either way of sending it. */
interface Outgoing {
  subject: string
  content: string
  attachment?: { url: string; fileName: string }
}

type Transport = (to: string, message: Outgoing, timeout: number) => Promise<void>

/**
 * A mark only the person checking can see (Gmail: Show original): which way the email actually
 * went, added by the way that sent it, so an email that fell back says so.
 */
const markedVia = (content: string, route: EmailRoute) => `${content}<!-- via: ${route} -->`

async function post(url: string | URL, init: RequestInit, timeout: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) })
  } catch {
    throw new EmailSendError('Could not reach the email provider.')
  }
}

/**
 * Votel's template endpoint does not put the caller's values into the email, so the message
 * is built here and sent whole through `/api/emails/test` (proof of concept, 2026-11-15).
 */
function apiTransport(config: VotelConfig): Transport {
  return async (to, { subject, content, attachment }, timeout) => {
    const response = await post(new URL('/api/emails/test', config.apiHost), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': config.apiKey },
      body: JSON.stringify({
        recipient_emails: to,
        subject,
        content: markedVia(content, 'api'),
        ...(attachment && { attachments: [{ url: attachment.url, filename: attachment.fileName, name: attachment.fileName, content_type: 'application/pdf' }] }),
        is_marketing: false,
        from_email: config.fromEmail,
        from_name: config.fromName,
        reply_to: config.replyTo,
      }),
    }, timeout)
    if (response.status === 401 || response.status === 403) {
      throw new EmailSendError(`The email provider refused the key (status ${response.status}). Check VOTEL_API_KEY.`)
    }
    if (GONE.has(response.status)) throw new EmailSendError(`The email provider's send endpoint is gone (status ${response.status}).`, { routeGone: true })
    if (!response.ok) throw new EmailSendError(`The email provider did not accept the email (status ${response.status}).`)
  }
}

/**
 * Votel's workflow route: the app posts the built email to the workflow's webhook, and the
 * workflow's email step sends it (verified 2026-12-03, docs/votel/workflows-crm.md). Votel only
 * queues it: an accepted post says nothing of delivery. The fields go both at the top level and
 * under `payload`, as the workflow reads `{{trigger.payload.<field>}}`.
 */
function workflowTransport(webhookUrl: string): Transport {
  return async (to, { subject, content, attachment }, timeout) => {
    const fields = { email: to, subject, html: markedVia(content, 'workflow'), attachment_url: attachment?.url ?? '', attachment_name: attachment?.fileName ?? '' }
    const response = await post(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, payload: fields }),
    }, timeout)
    if (GONE.has(response.status)) throw new EmailSendError(`The email workflow is gone (status ${response.status}).`, { routeGone: true })
    if (!response.ok) throw new EmailSendError(`The email workflow did not accept the email (status ${response.status}).`)
  }
}

/**
 * The chosen way first; the other only when the chosen one answers that it is gone, so an email
 * is never sent twice. `onFallback` hears each time, to mark the business for attention.
 */
function routed(chosen: Transport, other: Transport | undefined, onFallback: (detail: string) => void): Transport {
  if (!other) return chosen
  return async (to, message, timeout) => {
    try {
      await chosen(to, message, timeout)
    } catch (error) {
      if (!(error instanceof EmailSendError && error.routeGone)) throw error
      onFallback(error.message)
      await other(to, message, timeout)
    }
  }
}

function senderOver(send: Transport): EmailSender {
  return {
    sendSignInCode: (to, code) => send(to, signInEmail(code), SEND_TIMEOUT_MS),
    sendDocument: (to, { subject, fileName, url }) =>
      // A printer may print the body as a page of its own, so there is nothing in it.
      send(to, { subject, content: '<p>&nbsp;</p>', attachment: { url, fileName } }, DOCUMENT_TIMEOUT_MS),
    sendNotification: (to, message) =>
      message.attachment
        ? send(to, { ...notificationEmail(message), attachment: message.attachment }, DOCUMENT_TIMEOUT_MS)
        : send(to, notificationEmail(message), SEND_TIMEOUT_MS),
  }
}

export function createVotelEmailSender(config: VotelConfig): EmailSender {
  return senderOver(apiTransport(config))
}

/** A business's own email settings and key (from `business_messaging` and Vault); any may be missing. */
export interface BusinessEmailSettings {
  apiKey?: string | null
  fromEmail?: string | null
  fromName?: string | null
  replyTo?: string | null
  /** Which way its email goes; the API when it has not said. */
  route?: EmailRoute | null
  /** Its email workflow's webhook address (a key: it sends email as the business). */
  workflowUrl?: string | null
}

/**
 * The settings a business's emails go out with: its own where it has them, else the project's
 * (the values every business shared before each had its own). The provider's address is the
 * project's.
 */
export function votelConfigFor(own: BusinessEmailSettings | undefined, readEnv: (name: string) => string | undefined): VotelConfig {
  const pick = (mine: string | null | undefined, name: string): string => {
    const value = mine || readEnv(name)
    if (!value) throw new EmailSendError(`The ${name} secret is not set.`)
    return value
  }
  return {
    apiHost: pick(undefined, 'VOTEL_API_HOST'),
    apiKey: pick(own?.apiKey, 'VOTEL_API_KEY'),
    fromEmail: pick(own?.fromEmail, 'VOTEL_FROM_EMAIL'),
    fromName: pick(own?.fromName, 'VOTEL_FROM_NAME'),
    replyTo: pick(own?.replyTo, 'VOTEL_REPLY_TO'),
  }
}

/**
 * A business's sender: its chosen way, and the other way kept for when the chosen one is gone.
 * A business that chose the workflow but has no webhook address yet sends through the API.
 */
export function businessEmailSender(
  own: BusinessEmailSettings | undefined,
  readEnv: (name: string) => string | undefined,
  onFallback: (detail: string) => void = () => {},
): EmailSender {
  const api = (): Transport => apiTransport(votelConfigFor(own, readEnv))
  const workflow = own?.workflowUrl ? workflowTransport(own.workflowUrl) : undefined
  if (own?.route === 'workflow' && workflow) {
    let fallback: Transport | undefined
    try {
      fallback = api()
    } catch {
      fallback = undefined
    }
    return senderOver(routed(workflow, fallback, onFallback))
  }
  if (own?.route === 'workflow') onFallback('The email route is the workflow, but its webhook address is not set.')
  return senderOver(routed(api(), workflow, onFallback))
}

const OWN_SETTINGS_KEPT_MS = 5 * 60_000

/**
 * One sender per business, each with that business's own settings, read once and kept for five
 * minutes so a batch of messages does not read the key again for each one. `onFallback` hears when
 * a business's email went the other way, with the business and why.
 */
export function createBusinessEmailSenders(
  loadOwn: (businessId: string) => Promise<BusinessEmailSettings | undefined>,
  readEnv: (name: string) => string | undefined,
  now: () => number = Date.now,
  onFallback: (businessId: string, detail: string) => void = () => {},
): { forBusiness(businessId: string): Promise<EmailSender> } {
  const kept = new Map<string, { sender: EmailSender; until: number }>()
  return {
    async forBusiness(businessId) {
      const known = kept.get(businessId)
      if (known && known.until > now()) return known.sender
      const sender = businessEmailSender(await loadOwn(businessId), readEnv, (detail) => onFallback(businessId, detail))
      kept.set(businessId, { sender, until: now() + OWN_SETTINGS_KEPT_MS })
      return sender
    },
  }
}

/** Builds the sender from the function's secrets; `readEnv` is `Deno.env.get` there. */
export function createEmailSender(readEnv: (name: string) => string | undefined): EmailSender {
  const required = (name: string): string => {
    const value = readEnv(name)
    if (!value) throw new EmailSendError(`The ${name} secret is not set.`)
    return value
  }
  return createVotelEmailSender({
    apiHost: required('VOTEL_API_HOST'),
    apiKey: required('VOTEL_API_KEY'),
    fromEmail: required('VOTEL_FROM_EMAIL'),
    fromName: required('VOTEL_FROM_NAME'),
    replyTo: required('VOTEL_REPLY_TO'),
  })
}
