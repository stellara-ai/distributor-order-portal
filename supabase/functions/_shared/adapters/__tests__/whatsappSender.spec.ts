import { afterEach, describe, expect, it, vi } from 'vitest'

import { sendWhatsApp, whatsappNumber, WhatsAppSendError } from '../whatsappSender.ts'

const config = { apiHost: 'https://api.example.com', apiKey: 'test-key', channelId: '00000000-0000-4000-8000-000000000001' }
const message = { template: 'driver_order_new', language: 'en' as const, params: ['1052', 'Sample Kitchen', 'Wed, Dec 9', '6 Case Roma tomatoes', 'drive'], text: 'New order 1052' }

afterEach(() => vi.unstubAllGlobals())

describe('sending a WhatsApp through Votel', () => {
  it('sends the template and its blanks from the business’s channel, to the number in digits', async () => {
    const fetch = vi.fn(async () => new Response('{"status":"queued"}', { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    await sendWhatsApp(config, '+1 (555) 555-0123', message)
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.com/api/messaging/send')
    expect(init.headers).toMatchObject({ 'X-API-Key': 'test-key' })
    expect(JSON.parse(init.body as string)).toEqual({
      sender_type: 'whatsapp',
      sender_identifier: config.channelId,
      message_data: { recipient: '15555550123', content: 'New order 1052', template_name: 'driver_order_new', template_language: 'en', template_params: message.params },
    })
  })

  it('says a refused message is not worth trying again, and a server fault is', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 422 })))
    await expect(sendWhatsApp(config, '+15555550123', message)).rejects.toMatchObject({ invalid: true })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })))
    await expect(sendWhatsApp(config, '+15555550123', message)).rejects.toMatchObject({ invalid: false })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    await expect(sendWhatsApp(config, '+15555550123', message)).rejects.toThrow('Check the Votel key')
  })

  it('refuses what is not a phone number without calling Votel', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(sendWhatsApp(config, 'none', message)).rejects.toBeInstanceOf(WhatsAppSendError)
    expect(fetch).not.toHaveBeenCalled()
    expect(whatsappNumber('+52 55 1234 5678')).toBe('525512345678')
  })
})
