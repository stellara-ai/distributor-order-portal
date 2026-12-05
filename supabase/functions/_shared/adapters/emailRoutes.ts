/**
 * The ways an email built whole by the app can leave through Votel, and the chain that tries them
 * in turn. Each way says, by the error it throws, whether the email certainly did not leave; only
 * then is the next way tried, so an email is never sent twice.
 *
 * Nothing here logs, or puts in an error, the content, the API key or a recipient.
 */

/**
 * How a business's email goes out, in the order tried by default:
 * - `messaging`: Votel's production send (`/api/messaging/send`), marked transactional;
 * - `workflow`: a Votel workflow whose email step sends what the app posts to its webhook;
 * - `api`: Votel's test send (`/api/emails/test`), proven since 2026-11-15, kept as the last resort.
 */
export type EmailRoute = 'messaging' | 'workflow' | 'api'
export const emailRoutes: readonly EmailRoute[] = ['messaging', 'workflow', 'api']

export class EmailSendError extends Error {
  /**
   * The way answered so that the email certainly did not leave (refused, gone, too many at once),
   * so the next way may be tried without sending it twice. A timeout, a lost connection or a
   * server error is never this: the email may have left.
   */
  readonly notSent: boolean

  constructor(message: string, { notSent = false }: { notSent?: boolean } = {}) {
    super(message)
    this.name = 'EmailSendError'
    this.notSent = notSent
  }
}

/** The answers that mean the email was refused before it was taken: bad request, key refused, gone, too many. */
const REFUSED = new Set([400, 401, 403, 404, 405, 410, 413, 415, 422, 429])

/** One email, built whole by the app. A sign-in code is `otp`; anything else is `transactional`. */
export interface Outgoing {
  subject: string
  content: string
  kind: 'otp' | 'transactional'
  attachment?: { url: string; fileName: string }
}

export interface Way {
  route: EmailRoute
  /** Whether this way can send a document with the email; one that cannot is passed over for such an email. */
  attaches: boolean
  send(to: string, message: Outgoing, timeout: number): Promise<void>
}

export interface VotelConfig {
  apiHost: string
  apiKey: string
  fromEmail: string
  fromName: string
  /** Where an answer goes: the sending address may have no inbox. */
  replyTo: string
}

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

function judge(response: Response, what: string): void {
  if (response.ok) return
  const refused = REFUSED.has(response.status)
  const keyHint = response.status === 401 || response.status === 403 ? ' Check the Votel key.' : ''
  throw new EmailSendError(`${what} did not take the email (status ${response.status}).${keyHint}`, { notSent: refused })
}

/**
 * Votel's production send. `sender_identifier` is the business's email channel (its sending
 * address in Votel). Its reference names no attachments, so it takes documents only for a business
 * marked so (`attaches`), sent as on the test send, once a test there shows they arrive.
 */
export function messagingWay(config: VotelConfig, channelId: string, attaches = false): Way {
  return {
    route: 'messaging',
    attaches,
    async send(to, { subject, content, kind, attachment }, timeout) {
      const html = markedVia(content, 'messaging')
      const response = await post(new URL('/api/messaging/send', config.apiHost), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': config.apiKey },
        body: JSON.stringify({
          sender_type: 'email',
          sender_identifier: channelId,
          message_type: kind,
          // Votel sends `content` as the email and ignores `html_content` beside it (2026-12-04), so the
          // built HTML goes in both.
          message_data: {
            recipient: to,
            subject,
            content: html,
            html_content: html,
            sender: config.fromEmail,
            sender_name: config.fromName,
            ...(attachment && { attachments: [{ url: attachment.url, filename: attachment.fileName, name: attachment.fileName, content_type: 'application/pdf' }] }),
          },
        }),
      }, timeout)
      judge(response, 'Votel\'s send')
    },
  }
}

/** Votel's test send: whatever subject and HTML the app passes, with documents by link. */
export function testWay(config: VotelConfig): Way {
  return {
    route: 'api',
    attaches: true,
    async send(to, { subject, content, attachment }, timeout) {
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
      judge(response, 'Votel\'s test send')
    },
  }
}

/**
 * A Votel workflow's webhook: its email step sends what is posted (verified 2026-12-03,
 * docs/votel/workflows-crm.md). Votel only queues it: an accepted post says nothing of delivery.
 * The fields go both at the top level and under `payload`, as the workflow reads
 * `{{trigger.payload.<field>}}`.
 */
export function workflowWay(webhookUrl: string): Way {
  return {
    route: 'workflow',
    attaches: true,
    async send(to, { subject, content, attachment }, timeout) {
      const fields = { email: to, subject, html: markedVia(content, 'workflow'), attachment_url: attachment?.url ?? '', attachment_name: attachment?.fileName ?? '' }
      const response = await post(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, payload: fields }),
      }, timeout)
      judge(response, 'The email workflow')
    },
  }
}

/**
 * The ways in turn: the next only when the one before certainly did not send. A way that cannot
 * attach is passed over, without a word, for an email with a document. `onFallback` hears each
 * time a way refused and the next was tried, to mark the business for attention.
 */
export function chain(ways: Way[], onFallback: (detail: string) => void) {
  return async (to: string, message: Outgoing, timeout: number): Promise<void> => {
    const able = ways.filter((way) => way.attaches || !message.attachment)
    if (able.length === 0) throw new EmailSendError('No way of sending email is set up for this business.')
    for (const [index, way] of able.entries()) {
      try {
        await way.send(to, message, timeout)
        return
      } catch (error) {
        const next = able[index + 1]
        if (!(error instanceof EmailSendError && error.notSent) || !next) throw error
        onFallback(`${way.route}: ${error.message} Trying ${next.route}.`)
      }
    }
  }
}
