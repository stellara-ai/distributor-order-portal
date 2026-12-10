import { afterEach, describe, expect, it, vi } from 'vitest'

import { businessEmailSender, createBusinessEmailSenders, createEmailSender, EmailSendError, votelConfigFor } from '../emailSender.ts'

const secrets: Record<string, string> = {
  VOTEL_API_HOST: 'https://mail.example.com',
  VOTEL_API_KEY: 'the-key',
  VOTEL_FROM_EMAIL: 'orders@example.com',
  VOTEL_FROM_NAME: 'Orders',
  VOTEL_REPLY_TO: 'office@example.com',
}
const sender = () => createEmailSender((name) => secrets[name])

function answer(status: number) {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status }))
  vi.stubGlobal('fetch', send)
  return send
}

/** The error's whole text, to be sure it carries nothing private. */
async function failure(work: Promise<void>): Promise<string> {
  const error: unknown = await work.then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(EmailSendError)
  return String((error as Error).stack)
}

describe('the sign-in email', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('carries the code, in both languages, to the person alone, and is not marketing', async () => {
    const send = answer(200)
    await sender().sendSignInCode('ana@example.com', '123456')
    const [url, request] = send.mock.calls[0] ?? []
    const body = JSON.parse(String(request?.body)) as Record<string, unknown>
    expect(String(url)).toBe('https://mail.example.com/api/emails/test')
    expect(request?.headers).toMatchObject({ 'X-API-Key': 'the-key' })
    expect(body).toMatchObject({ recipient_emails: 'ana@example.com', is_marketing: false, from_email: 'orders@example.com', reply_to: 'office@example.com' })
    expect(body.content).toContain('123456')
    expect(body.content).toContain('Enter this code')
    expect(body.content).toContain('Escriba este código')
    expect(body.subject).not.toContain('123456')
  })

  it('offers a button that signs in with a tap when there is a link, and none otherwise', async () => {
    const send = answer(200)
    await sender().sendSignInCode('ana@example.com', '123456', 'https://portal.example.com/in#abc')
    const content = String((JSON.parse(String(send.mock.calls[0]?.[1]?.body)) as Record<string, unknown>).content)
    expect(content).toContain('href="https://portal.example.com/in#abc"')
    expect(content).toContain('Sign in · Entrar')
    await sender().sendSignInCode('ana@example.com', '123456', 'javascript:alert(1)')
    expect(String(send.mock.calls[1]?.[1]?.body)).not.toContain('javascript')
    await sender().sendSignInCode('ana@example.com', '123456')
    expect(String(send.mock.calls[2]?.[1]?.body)).not.toContain('href')
  })

  it('puts nothing but letters and digits of the code into the page', async () => {
    const send = answer(200)
    await sender().sendSignInCode('ana@example.com', '<b>12</b>')
    expect(String(send.mock.calls[0]?.[1]?.body)).not.toContain('<b>12')
  })

  it.each([401, 403, 500])('fails on status %i without giving away the code, the key or the person', async (status) => {
    answer(status)
    const text = await failure(sender().sendSignInCode('ana@example.com', '123456'))
    expect(text).not.toMatch(/123456|the-key|ana@example/)
  })

  it('fails the same way when the provider cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new Error('the-key ana@example.com 123456')))
    const text = await failure(sender().sendSignInCode('ana@example.com', '123456'))
    expect(text).not.toMatch(/123456|the-key|ana@example/)
  })

  it.each(Object.keys(secrets))('says which secret is missing: %s', (missing) => {
    expect(() => createEmailSender((name) => (name === missing ? undefined : secrets[name]))).toThrow(missing)
  })

  it('sends a document with nothing in the body', async () => {
    const send = answer(200)
    await sender().sendDocument('printer@example.com', { subject: '42', fileName: 'invoice-42.pdf', url: 'https://files/42.pdf' })
    const body = JSON.parse(String(send.mock.calls[0]?.[1]?.body))
    expect(body).toMatchObject({ recipient_emails: 'printer@example.com', subject: '42', is_marketing: false, reply_to: 'office@example.com' })
    expect(body.attachments).toMatchObject([{ url: 'https://files/42.pdf', filename: 'invoice-42.pdf' }])
  })

  it('sends a notification with its words escaped and a button only to an https link', async () => {
    const send = answer(200)
    const words = { open: 'Open the order', why: 'Change it in settings.' }
    await sender().sendNotification('chef@example.com', { title: 'Order 1 <b>confirmed</b>', body: 'Tom & Jerry’s', link: 'https://order.example.com/order/history?order=1&x="y"', ...words })
    const body = JSON.parse(String(send.mock.calls[0]?.[1]?.body))
    expect(body).toMatchObject({ recipient_emails: 'chef@example.com', subject: 'Order 1 <b>confirmed</b>', is_marketing: false })
    expect(body.content).toContain('Order 1 &#60;b&#62;confirmed&#60;/b&#62;')
    expect(body.content).toContain('Tom &#38; Jerry’s')
    expect(body.content).toContain('href="https://order.example.com/order/history?order=1&#38;x=&#34;y&#34;"')

    await sender().sendNotification('chef@example.com', { title: 't', body: 'b', link: 'javascript:alert(1)', ...words })
    expect(JSON.parse(String(send.mock.calls[1]?.[1]?.body)).content).not.toContain('href')
  })
})

describe('each business sends with its own settings', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses the business own key, sender and reply-to, and the project for anything it lacks', () => {
    const config = votelConfigFor({ apiKey: 'its-key', fromEmail: 'portal@a.test', fromName: null, replyTo: 'support@a.test' }, (name) => secrets[name])
    expect(config).toEqual({ apiHost: 'https://mail.example.com', apiKey: 'its-key', fromEmail: 'portal@a.test', fromName: 'Orders', replyTo: 'support@a.test' })
    expect(votelConfigFor(undefined, (name) => secrets[name])).toMatchObject({ apiKey: 'the-key', fromEmail: 'orders@example.com', replyTo: 'office@example.com' })
  })

  it('refuses when neither the business nor the project has a value', () => {
    expect(() => votelConfigFor({ apiKey: null }, () => undefined)).toThrow(EmailSendError)
  })

  it('reads a business once for five minutes, then again', async () => {
    const send = answer(200)
    let clock = 0
    const load = vi.fn(async (id: string) => ({ apiKey: `key-of-${id}` }))
    const senders = createBusinessEmailSenders(load, (name) => secrets[name], () => clock)
    await (await senders.forBusiness('a')).sendSignInCode('ana@example.com', '1')
    await (await senders.forBusiness('a')).sendSignInCode('ana@example.com', '2')
    await (await senders.forBusiness('b')).sendSignInCode('bea@example.com', '3')
    expect(load).toHaveBeenCalledTimes(2)
    expect(send.mock.calls.map(([, request]) => (request?.headers as Record<string, string>)['X-API-Key'])).toEqual(['key-of-a', 'key-of-a', 'key-of-b'])
    clock = 5 * 60_000 + 1
    await senders.forBusiness('a')
    expect(load).toHaveBeenCalledTimes(3)
  })
})

describe('the ways each business sends by, and the fallback', () => {
  afterEach(() => vi.unstubAllGlobals())

  const hook = 'https://hooks.example.com/w/1'
  const channelId = '0b6c7a52-3d1e-4f6a-9c1b-2a7e5d8f9a10'
  const env = (name: string) => secrets[name]
  const routeOf = (url: unknown) => (String(url) === hook ? 'workflow' : String(url).endsWith('/api/messaging/send') ? 'messaging' : 'api')
  /** Answers by way: each with its own status. */
  function answers(status: Partial<Record<'messaging' | 'workflow' | 'api', number>>) {
    const send = vi.fn<typeof fetch>().mockImplementation(async (url) => new Response(null, { status: status[routeOf(url)] ?? 200 }))
    vi.stubGlobal('fetch', send)
    return send
  }
  const routes = (send: ReturnType<typeof answers>) => send.mock.calls.map(([url]) => routeOf(url))
  const everyWay = { channelId, workflowUrl: hook }

  it('sends by Votel\'s send first when the business has not chosen, then the workflow, then the test send', async () => {
    const send = answers({ messaging: 422, workflow: 404 })
    await businessEmailSender(everyWay, env).sendSignInCode('ana@example.com', '1')
    expect(routes(send)).toEqual(['messaging', 'workflow', 'api'])
  })

  it('marks a sign-in code as one, anything else as transactional, with the business\'s channel and sender', async () => {
    const send = answers({})
    const sender = businessEmailSender(everyWay, env)
    await sender.sendSignInCode('ana@example.com', '123456')
    await sender.sendNotification('ana@example.com', { title: 'Delivered', body: 'Order 1001', open: 'Open', why: 'You ordered it' })
    const [code, notice] = send.mock.calls.map(([, request]) => JSON.parse(String(request?.body)))
    expect(code).toMatchObject({ sender_type: 'email', sender_identifier: channelId, message_type: 'otp', message_data: { recipient: 'ana@example.com', sender: 'orders@example.com', sender_name: 'Orders' } })
    expect(code.message_data.html_content).toContain('123456')
    expect(code.message_data.content).toBe(code.message_data.html_content)
    expect(notice.message_type).toBe('transactional')
    expect(send.mock.calls[0]?.[1]?.headers).toMatchObject({ 'X-API-Key': 'the-key' })
  })

  it('passes over Votel\'s send, without a word, for an email with a document', async () => {
    const send = answers({})
    const heard = vi.fn()
    await businessEmailSender(everyWay, env, heard).sendDocument('printer@example.com', { subject: '42', fileName: 'invoice-42.pdf', url: 'https://files/42.pdf' })
    expect(routes(send)).toEqual(['workflow'])
    expect(heard).not.toHaveBeenCalled()
  })

  it('sends a document by Votel\'s send for a business marked so, the document by its link', async () => {
    const send = answers({})
    await businessEmailSender({ ...everyWay, channelAttaches: true }, env).sendDocument('printer@example.com', { subject: '42', fileName: 'invoice-42.pdf', url: 'https://files/42.pdf' })
    expect(routes(send)).toEqual(['messaging'])
    const body = JSON.parse(String(send.mock.calls[0]?.[1]?.body))
    expect(body.message_data.attachments).toEqual([{ url: 'https://files/42.pdf', filename: 'invoice-42.pdf', name: 'invoice-42.pdf', content_type: 'application/pdf' }])
  })

  it('sends by the workflow when chosen, the email built whole, at the top level and under payload', async () => {
    const send = answers({})
    await businessEmailSender({ ...everyWay, route: 'workflow' }, env).sendDocument('printer@example.com', { subject: '42', fileName: 'invoice-42.pdf', url: 'https://files/42.pdf' })
    expect(routes(send)).toEqual(['workflow'])
    const body = JSON.parse(String(send.mock.calls[0]?.[1]?.body))
    const fields = { email: 'printer@example.com', subject: '42', attachment_url: 'https://files/42.pdf', attachment_name: 'invoice-42.pdf' }
    expect(body).toMatchObject({ ...fields, payload: fields })
    expect(send.mock.calls[0]?.[1]?.headers).not.toHaveProperty('X-API-Key')
  })

  it('keeps the test send first for a business that chose it, the others after', async () => {
    const send = answers({ api: 410, messaging: 410 })
    await businessEmailSender({ ...everyWay, route: 'api' }, env).sendSignInCode('ana@example.com', '1')
    expect(routes(send)).toEqual(['api', 'messaging', 'workflow'])
  })

  it.each([400, 401, 403, 404, 405, 410, 422, 429])('turns to the next way when one refused the email (%i), and says so', async (status) => {
    const send = answers({ messaging: status })
    const heard = vi.fn()
    await businessEmailSender(everyWay, env, heard).sendSignInCode('ana@example.com', '1')
    expect(routes(send)).toEqual(['messaging', 'workflow'])
    expect(heard).toHaveBeenCalledWith(expect.stringContaining(String(status)))
  })

  it.each([500, 502, 503, 504])('never sends twice when a way may have sent (%i)', async (status) => {
    const send = answers({ messaging: status })
    await expect(businessEmailSender(everyWay, env).sendSignInCode('ana@example.com', '1')).rejects.toBeInstanceOf(EmailSendError)
    expect(routes(send)).toEqual(['messaging'])
  })

  it('never sends twice after a timeout or a lost connection', async () => {
    const send = vi.fn<typeof fetch>().mockRejectedValue(new Error('timeout'))
    vi.stubGlobal('fetch', send)
    await expect(businessEmailSender(everyWay, env).sendSignInCode('ana@example.com', '1')).rejects.toBeInstanceOf(EmailSendError)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('fails, saying nothing was sent, when the last way refused too', async () => {
    const send = answers({ api: 404 })
    await expect(businessEmailSender({}, env).sendSignInCode('ana@example.com', '1')).rejects.toMatchObject({ notSent: true })
    expect(routes(send)).toEqual(['api'])
  })

  it('leaves out a way not set up, and says so when it was the one chosen', async () => {
    const send = answers({})
    const heard = vi.fn()
    await businessEmailSender({ route: 'messaging' }, env, heard).sendSignInCode('ana@example.com', '1')
    expect(routes(send)).toEqual(['api'])
    expect(heard).toHaveBeenCalledOnce()
    const quiet = vi.fn()
    businessEmailSender({}, env, quiet)
    expect(quiet).not.toHaveBeenCalled()
  })

  it('marks each email, out of sight, with the way it actually went', async () => {
    const send = answers({ messaging: 404, workflow: 404 })
    await businessEmailSender(everyWay, env).sendSignInCode('ana@example.com', '1')
    const [first, second, sent] = send.mock.calls.map(([, request]) => JSON.parse(String(request?.body)))
    expect(first.message_data.html_content).toMatch(/<!-- via: messaging -->$/)
    expect(second.html).toMatch(/<!-- via: workflow -->$/)
    expect(sent.content).toMatch(/<!-- via: api -->$/)
    expect(sent.content).not.toContain('via: messaging')
  })

  it('tells which business went another way', async () => {
    answers({ messaging: 410 })
    const heard = vi.fn()
    const senders = createBusinessEmailSenders(async () => everyWay, env, Date.now, heard)
    await (await senders.forBusiness('a')).sendSignInCode('ana@example.com', '1')
    expect(heard).toHaveBeenCalledWith('a', expect.stringContaining('410'))
  })
})
