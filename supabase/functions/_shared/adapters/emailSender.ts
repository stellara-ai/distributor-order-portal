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
  /** The words around it: the button's and why it came. */
  open: string
  why: string
}

export class EmailSendError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EmailSendError'
  }
}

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

/**
 * Votel's template endpoint does not put the caller's values into the email, so the message
 * is built here and sent whole through `/api/emails/test` (proof of concept, 2026-11-15).
 */
export function createVotelEmailSender(config: VotelConfig): EmailSender {
  async function send(to: string, message: { subject: string; content: string; attachments?: object[] }, timeout: number): Promise<void> {
      let response: Response
      try {
        response = await fetch(new URL('/api/emails/test', config.apiHost), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-API-Key': config.apiKey },
          body: JSON.stringify({
            recipient_emails: to,
            ...message,
            is_marketing: false,
            from_email: config.fromEmail,
            from_name: config.fromName,
            reply_to: config.replyTo,
          }),
          signal: AbortSignal.timeout(timeout),
        })
      } catch {
        throw new EmailSendError('Could not reach the email provider.')
      }
      if (response.status === 401 || response.status === 403) {
        throw new EmailSendError(`The email provider refused the key (status ${response.status}). Check VOTEL_API_KEY.`)
      }
      if (!response.ok) throw new EmailSendError(`The email provider did not accept the email (status ${response.status}).`)
  }

  return {
    sendSignInCode: (to, code) => send(to, signInEmail(code), SEND_TIMEOUT_MS),
    sendDocument: (to, { subject, fileName, url }) =>
      // A printer may print the body as a page of its own, so there is nothing in it.
      send(to, { subject, content: '<p>&nbsp;</p>', attachments: [{ url, filename: fileName, name: fileName, content_type: 'application/pdf' }] }, DOCUMENT_TIMEOUT_MS),
    sendNotification: (to, message) => send(to, notificationEmail(message), SEND_TIMEOUT_MS),
  }
}

/** A business's own email settings and key (from `business_messaging` and Vault); any may be missing. */
export interface BusinessEmailSettings {
  apiKey?: string | null
  fromEmail?: string | null
  fromName?: string | null
  replyTo?: string | null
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

const OWN_SETTINGS_KEPT_MS = 5 * 60_000

/**
 * One sender per business, each with that business's own settings, read once and kept for five
 * minutes so a batch of messages does not read the key again for each one.
 */
export function createBusinessEmailSenders(
  loadOwn: (businessId: string) => Promise<BusinessEmailSettings | undefined>,
  readEnv: (name: string) => string | undefined,
  now: () => number = Date.now,
): { forBusiness(businessId: string): Promise<EmailSender> } {
  const kept = new Map<string, { sender: EmailSender; until: number }>()
  return {
    async forBusiness(businessId) {
      const known = kept.get(businessId)
      if (known && known.until > now()) return known.sender
      const sender = createVotelEmailSender(votelConfigFor(await loadOwn(businessId), readEnv))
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
