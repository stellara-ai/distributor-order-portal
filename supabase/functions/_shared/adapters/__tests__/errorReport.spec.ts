import { describe, expect, it, vi } from 'vitest'

import { createErrorReport, parseDsn } from '../errorReport.ts'

const DSN = 'https://abc123@o42.ingest.us.sentry.io/4507'
const at = new Date('2026-12-08T15:00:00Z')

function reporter(answer: Response | Error = new Response(null, { status: 200 })) {
  const send = vi.fn<typeof fetch>(async () => {
    if (answer instanceof Error) throw answer
    return answer
  })
  const report = createErrorReport({ dsn: DSN, environment: 'staging', send, now: () => at, newId: () => 'e'.repeat(32) })
  const sent = () => {
    const [url, init] = send.mock.calls[0] ?? []
    const [envelope, item, event] = String(init?.body).split('\n').map((line) => JSON.parse(line))
    return { url, headers: init?.headers as Record<string, string>, envelope, item, event }
  }
  return { report, send, sent }
}

describe('reporting a problem to the error tracker', () => {
  it('reads the project and key from the DSN, and refuses what is not one', () => {
    expect(parseDsn(DSN)).toEqual({ raw: DSN, endpoint: 'https://o42.ingest.us.sentry.io/api/4507/envelope/', key: 'abc123' })
    expect(parseDsn('not a dsn')).toBeUndefined()
    expect(parseDsn('https://o42.ingest.us.sentry.io/4507')).toBeUndefined()
  })

  it('sends one event, grouped by function and what failed, with nothing personal in it', async () => {
    const { report, sent } = reporter()
    await report({ fn: 'orders', what: 'submitOrder failed', error: new Error('insert refused for ana@example.com'), tags: { request_id: 'r1' } })
    const { url, headers, envelope, item, event } = sent()
    expect(url).toBe('https://o42.ingest.us.sentry.io/api/4507/envelope/')
    expect(headers['X-Sentry-Auth']).toContain('sentry_key=abc123')
    expect(envelope).toEqual({ event_id: 'e'.repeat(32), dsn: DSN, sent_at: at.toISOString() })
    expect(item).toEqual({ type: 'event' })
    expect(event).toMatchObject({
      event_id: 'e'.repeat(32),
      timestamp: at.getTime() / 1000,
      level: 'error',
      environment: 'staging',
      tags: { side: 'server', function: 'orders', request_id: 'r1' },
      fingerprint: ['orders', 'submitOrder failed'],
      exception: { values: [{ type: 'Error', value: 'insert refused for [email]' }] },
    })
    expect(JSON.stringify(event)).not.toContain('ana@example.com')
  })

  it('reports a problem with no error by what failed', async () => {
    const { report, sent } = reporter()
    await report({ fn: 'send-email', what: 'hook secret missing' })
    expect(sent().event.exception.values).toEqual([{ type: 'Problem', value: 'hook secret missing' }])
  })

  it('never throws when the tracker cannot be reached or refuses', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(reporter(new Error('offline')).report({ fn: 'notify', what: 'run failed' })).resolves.toBeUndefined()
    await expect(reporter(new Response(null, { status: 429 })).report({ fn: 'notify', what: 'run failed' })).resolves.toBeUndefined()
    expect(quiet).toHaveBeenCalledTimes(2)
    quiet.mockRestore()
  })

  it('does nothing without a DSN', async () => {
    const send = vi.fn<typeof fetch>()
    await createErrorReport({ dsn: undefined, environment: 'staging', send })({ fn: 'orders', what: 'x' })
    expect(send).not.toHaveBeenCalled()
  })
})
