import { afterEach, describe, expect, it, vi } from 'vitest'

import { sendSms, SmsSendError } from '../smsSender.ts'

const config = { apiHost: 'https://api.example.com', apiKey: 'test-key', channelId: '00000000-0000-4000-8000-000000000002', from: '+15555550100' }
const sent = (body: object) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }))

afterEach(() => vi.unstubAllGlobals())

describe('sending a text through Votel', () => {
  it('sends the text from the channel of the business’s number, to the number in E.164', async () => {
    const fetch = sent({ success: true, sms_log_id: 'x', message_id: 'y', status: 'queued' })
    vi.stubGlobal('fetch', fetch)
    await sendSms(config, '(555) 555-0123', 'LAMO: Order 1057 confirmed')
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.com/api/messaging/send')
    expect(init.headers).toMatchObject({ 'X-API-Key': 'test-key' })
    expect(JSON.parse(init.body as string)).toEqual({
      sender_type: 'sms',
      sender_identifier: config.channelId,
      message_type: 'notification',
      message_data: { recipient: '+15555550123', content: 'LAMO: Order 1057 confirmed', sender: '+15555550100' },
    })
  })

  it('sends a sign-in code as Votel’s one-time code type', async () => {
    const fetch = sent({ success: true, status: 'queued' })
    vi.stubGlobal('fetch', fetch)
    await sendSms(config, '+15555550123', 'LAMO: Your sign-in code is 123456.', { kind: 'otp' })
    const [, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit]
    expect(JSON.parse(init.body as string)).toMatchObject({ sender_type: 'sms', message_type: 'otp' })
  })

  it('takes an answer of not sent as final', async () => {
    vi.stubGlobal('fetch', sent({ success: false, error: 'opted out' }))
    await expect(sendSms(config, '+15555550123', 'Hi')).rejects.toMatchObject({ invalid: true })
  })

  it('takes a failed status or an error, at the top or for the recipient, as not sent, with no number in the reason', async () => {
    vi.stubGlobal('fetch', sent({ status: 'failed', message: 'No campaign for +1 555 555 0123' }))
    await expect(sendSms(config, '+15555550123', 'Hi')).rejects.toThrow('Votel did not send the text: No campaign for …')
    vi.stubGlobal('fetch', sent({ success: true, results: [{ status: 'rejected', error: 'Opted out' }] }))
    await expect(sendSms(config, '+15555550123', 'Hi')).rejects.toMatchObject({ invalid: true, message: 'Votel did not send the text: Opted out' })
    vi.stubGlobal('fetch', sent({ success: true, status: 'queued', error_message: 'Number not on a campaign' }))
    await expect(sendSms(config, '+15555550123', 'Hi')).rejects.toThrow('Number not on a campaign')
    vi.stubGlobal('fetch', sent({ success: true, message_id: 'y', status: 'queued', error_message: null }))
    await expect(sendSms(config, '+15555550123', 'Hi')).resolves.toBeUndefined()
  })

  it('says a refused text is not worth trying again, and a server fault is', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 422 })))
    await expect(sendSms(config, '+15555550123', 'Hi')).rejects.toMatchObject({ invalid: true })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })))
    await expect(sendSms(config, '+15555550123', 'Hi')).rejects.toMatchObject({ invalid: false })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    await expect(sendSms(config, '+15555550123', 'Hi')).rejects.toThrow('Check the Votel key')
  })

  it('refuses what is not a US phone number without calling Votel', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(sendSms(config, 'none', 'Hi')).rejects.toBeInstanceOf(SmsSendError)
    expect(fetch).not.toHaveBeenCalled()
  })
})
