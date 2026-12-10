/**
 * The only module the functions use to send email. They depend on `EmailSender`, so the provider
 * (Votel) is replaced by editing this file and `emailRoutes.ts`. Adapted from the proof of concept.
 *
 * Nothing here logs, or puts in an error, a sign-in code, the API key or a recipient.
 */
import { chain, EmailSendError, type EmailRoute, emailRoutes, messagingWay, type Outgoing, testWay, type VotelConfig, type Way, workflowWay } from './emailRoutes.ts'

export { EmailSendError, type EmailRoute, type VotelConfig } from './emailRoutes.ts'

export interface EmailSender {
  /** The code, and a button that signs in with a tap when there is a link (`core/signInLink.ts`). */
  sendSignInCode(to: string, code: string, link?: string): Promise<void>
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
  tap: ['Or sign in with one tap.', 'O entre con un toque.'],
  button: 'Sign in · Entrar',
}

function signInEmail(code: string, link?: string): { subject: string; content: string } {
  const digits = code.replace(/[^0-9A-Za-z]/g, '')
  const paragraphs = (lines: string[], style: string) => lines.map((line) => `<p style="${style}">${line}</p>`).join('')
  return {
    subject: signInWords.subject,
    content: [
      '<div style="font-family:Arial,Helvetica,sans-serif;color:#1d1d1f;background-color:#ffffff;max-width:480px;margin:0 auto;padding:24px;">',
      paragraphs(signInWords.intro, 'font-size:16px;margin:0 0 4px;'),
      `<p style="font-size:34px;font-weight:bold;letter-spacing:6px;text-align:center;margin:24px 0;">${digits}</p>`,
      ...(link && /^https:\/\//.test(link)
        ? [
            paragraphs(signInWords.tap, 'font-size:16px;margin:0 0 4px;'),
            `<p style="text-align:center;margin:16px 0 24px;"><a href="${escape(link)}" style="display:inline-block;background-color:#1d1d1f;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px;">${signInWords.button}</a></p>`,
          ]
        : []),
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

type Send = (to: string, message: Outgoing, timeout: number) => Promise<void>

function senderOver(send: Send): EmailSender {
  return {
    sendSignInCode: (to, code, link) => send(to, { ...signInEmail(code, link), kind: 'otp' }, SEND_TIMEOUT_MS),
    sendDocument: (to, { subject, fileName, url }) =>
      // A printer may print the body as a page of its own, so there is nothing in it.
      send(to, { subject, content: '<p>&nbsp;</p>', kind: 'transactional', attachment: { url, fileName } }, DOCUMENT_TIMEOUT_MS),
    sendNotification: (to, message) =>
      message.attachment
        ? send(to, { ...notificationEmail(message), kind: 'transactional', attachment: message.attachment }, DOCUMENT_TIMEOUT_MS)
        : send(to, { ...notificationEmail(message), kind: 'transactional' }, SEND_TIMEOUT_MS),
  }
}

/** The project's own sender, through Votel's test send: for a person in no business yet. */
export function createVotelEmailSender(config: VotelConfig): EmailSender {
  return senderOver(chain([testWay(config)], () => {}))
}

/** A business's own email settings and key (from `business_messaging` and Vault); any may be missing. */
export interface BusinessEmailSettings {
  apiKey?: string | null
  fromEmail?: string | null
  fromName?: string | null
  replyTo?: string | null
  /** Which way is tried first; the others follow in their usual order. Votel's send when it has not said. */
  route?: EmailRoute | null
  /** Its sending address's channel in Votel, which Votel's send needs; without it that way is not used. */
  channelId?: string | null
  /** Whether Votel's send carries its documents too; otherwise they go another way. */
  channelAttaches?: boolean | null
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
 * A business's sender: every way it has set up, its chosen one first and the others in their usual
 * order (Votel's send, the workflow, the test send). A way it has not set up is left out; when the
 * way it chose is not set up, `onFallback` hears so.
 */
export function businessEmailSender(
  own: BusinessEmailSettings | undefined,
  readEnv: (name: string) => string | undefined,
  onFallback: (detail: string) => void = () => {},
): EmailSender {
  let config: VotelConfig | undefined
  try {
    config = votelConfigFor(own, readEnv)
  } catch (error) {
    if (!own?.workflowUrl) throw error
  }
  const ways: Partial<Record<EmailRoute, Way>> = {
    messaging: config && own?.channelId ? messagingWay(config, own.channelId, own.channelAttaches === true) : undefined,
    workflow: own?.workflowUrl ? workflowWay(own.workflowUrl) : undefined,
    api: config ? testWay(config) : undefined,
  }
  const chosen = own?.route ?? 'messaging'
  if (own?.route && !ways[chosen]) onFallback(`The email route is ${chosen}, but it is not set up.`)
  const order = [chosen, ...emailRoutes.filter((route) => route !== chosen)]
  return senderOver(chain(order.flatMap((route) => ways[route] ?? []), onFallback))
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
