/**
 * Tells the error tracker (Sentry) that something failed on the server, through its envelope
 * endpoint: no SDK, so nothing is shared between the requests one function serves, and nothing
 * loads at a cold start. Text is scrubbed of email addresses and phone numbers before it leaves.
 * It also sends each scheduled run's check-in, so a job that stops running is noticed.
 * Without a DSN it does nothing. It never throws: a report that cannot be sent is only logged.
 */
import { scrubErrorText } from '../core/errorText.ts'

export interface Problem {
  /** The function, such as `orders` or `notify`. */
  fn: string
  /** What failed, in a few fixed words; problems with the same `fn` and `what` are one issue. */
  what: string
  error?: unknown
  tags?: Record<string, string>
}

export type ReportProblem = (problem: Problem) => Promise<void>

export interface ErrorReportConfig {
  dsn: string | undefined
  environment: string
  send?: typeof fetch
  now?: () => Date
  newId?: () => string
}

interface Dsn {
  raw: string
  endpoint: string
  key: string
}

export function parseDsn(dsn: string): Dsn | undefined {
  try {
    const url = new URL(dsn)
    const project = url.pathname.replace(/^\/+|\/+$/g, '')
    if (!url.username || !/^\d+$/.test(project)) return undefined
    return { raw: dsn, endpoint: `${url.protocol}//${url.host}/api/${project}/envelope/`, key: url.username }
  } catch {
    return undefined
  }
}

function describe(error: unknown): { type: string; value: string; stack?: string } {
  if (error instanceof Error) return { type: error.name || 'Error', value: error.message, ...(error.stack ? { stack: error.stack } : {}) }
  return { type: 'Error', value: typeof error === 'string' ? error : 'unknown' }
}

/** The envelope for one problem: its header, the item's header and the event, one per line. */
export function envelopeOf(problem: Problem, dsn: Dsn, environment: string, at: Date, eventId: string): string {
  const { type, value, stack } = problem.error === undefined ? { type: 'Problem', value: problem.what } : describe(problem.error)
  const event = {
    event_id: eventId,
    timestamp: at.getTime() / 1000,
    platform: 'javascript',
    level: 'error',
    logger: problem.fn,
    environment,
    tags: { side: 'server', function: problem.fn, ...problem.tags },
    fingerprint: [problem.fn, problem.what],
    message: { formatted: scrubErrorText(`${problem.fn}: ${problem.what}`) },
    exception: { values: [{ type, value: scrubErrorText(value) }] },
    ...(stack ? { extra: { stack: scrubErrorText(stack) } } : {}),
  }
  return [
    JSON.stringify({ event_id: eventId, dsn: dsn.raw, sent_at: at.toISOString() }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n')
}

/** Posts one envelope; never throws. */
function poster(dsn: Dsn, send: typeof fetch, label: string) {
  return async (body: string) => {
    try {
      const response = await send(dsn.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-sentry-envelope', 'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=order-portal/1, sentry_key=${dsn.key}` },
        body,
        signal: AbortSignal.timeout(3000),
      })
      if (!response.ok) console.error(`${label}: the tracker answered ${response.status}`)
    } catch (error) {
      console.error(`${label}: not sent: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }
}

function readDsn(raw: string | undefined): Dsn | undefined {
  const dsn = raw ? parseDsn(raw) : undefined
  if (raw && !dsn) console.error('errorReport: SENTRY_DSN is not a DSN; problems are only logged')
  return dsn
}

const newEventId = () => crypto.randomUUID().replaceAll('-', '')

export function createErrorReport(config: ErrorReportConfig): ReportProblem {
  const dsn = readDsn(config.dsn)
  if (!dsn) return async () => {}
  const post = poster(dsn, config.send ?? fetch, 'errorReport')
  const now = config.now ?? (() => new Date())
  const newId = config.newId ?? newEventId
  return (problem) => post(envelopeOf(problem, dsn, config.environment, now(), newId()))
}

/** A job the database's clock runs; the tracker raises an issue when its runs stop or keep failing. */
export interface Monitor {
  slug: string
  /** The job's schedule in UTC, as pg_cron has it. */
  crontab: string
  /** How many runs in a row may be missed or fail before the owner hears of it. */
  missedAfter: number
}

export type CheckIn = (monitor: Monitor, status: 'ok' | 'error', seconds: number) => Promise<void>

/** One run's check-in. It carries the monitor's settings, so the first one sets the monitor up. */
export function checkInEnvelopeOf(monitor: Monitor, status: 'ok' | 'error', seconds: number, dsn: Dsn, environment: string, at: Date, checkInId: string): string {
  return [
    JSON.stringify({ dsn: dsn.raw, sent_at: at.toISOString() }),
    JSON.stringify({ type: 'check_in' }),
    JSON.stringify({
      check_in_id: checkInId,
      monitor_slug: monitor.slug,
      status,
      duration: seconds,
      environment,
      monitor_config: {
        schedule: { type: 'crontab', value: monitor.crontab },
        checkin_margin: 1,
        max_runtime: 5,
        failure_issue_threshold: monitor.missedAfter,
        recovery_threshold: 1,
        timezone: 'UTC',
      },
    }),
  ].join('\n')
}

export function createCheckIn(config: ErrorReportConfig): CheckIn {
  const dsn = readDsn(config.dsn)
  if (!dsn) return async () => {}
  const post = poster(dsn, config.send ?? fetch, 'checkIn')
  const now = config.now ?? (() => new Date())
  const newId = config.newId ?? newEventId
  return (monitor, status, seconds) => post(checkInEnvelopeOf(monitor, status, seconds, dsn, config.environment, now(), newId()))
}
