import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { chooseSignInWay, type CodeDelivery, deliverSignInCode, SIGN_IN_CHOICE_MS, type SignInChoiceStore } from '../signInByText.ts'

const business = { id: 'b1', name: 'LAMO Distributor' }

function choiceStore(): SignInChoiceStore & { kept: unknown[]; dropped: unknown[] } {
  const kept: unknown[] = []
  const dropped: unknown[] = []
  return {
    kept,
    dropped,
    businessAt: vi.fn(async (host: string) => (host === 'portal.example.com' ? business : undefined)),
    keep: vi.fn(async (businessId: string, email: string, until: Date) => void kept.push({ businessId, email, until })),
    drop: vi.fn(async (businessId: string, email: string) => void dropped.push({ businessId, email })),
  }
}

describe('choosing how a sign-in code comes', () => {
  const now = new Date('2026-12-10T12:00:00Z')

  it('keeps "by text" for the address, for the business whose page it is, for a few minutes', async () => {
    const store = choiceStore()
    await chooseSignInWay(store, { host: 'Portal.Example.com:443', email: ' Ana@Example.com ', by: 'text' }, () => now)
    expect(store.kept).toEqual([{ businessId: 'b1', email: 'ana@example.com', until: new Date(now.getTime() + SIGN_IN_CHOICE_MS) }])
  })

  it('forgets an earlier "by text" when email is chosen', async () => {
    const store = choiceStore()
    await chooseSignInWay(store, { host: 'portal.example.com', email: 'ana@example.com', by: 'email' }, () => now)
    expect(store.dropped).toEqual([{ businessId: 'b1', email: 'ana@example.com' }])
    expect(store.kept).toEqual([])
  })

  it('answers the same whether or not the address has an account', async () => {
    const store = choiceStore()
    await expect(chooseSignInWay(store, { host: 'portal.example.com', email: 'nobody@example.com', by: 'text' }, () => now)).resolves.toEqual({})
  })

  it('refuses an address that is no business’s, and what is not an email', async () => {
    await expect(chooseSignInWay(choiceStore(), { host: 'elsewhere.example.com', email: 'ana@example.com', by: 'text' })).rejects.toMatchObject({ refusal: 'not_allowed' })
    await expect(chooseSignInWay(choiceStore(), { host: 'portal.example.com', email: 'not an email', by: 'text' })).rejects.toBeInstanceOf(RefusedError)
  })
})

function delivery(over: Partial<CodeDelivery> = {}): CodeDelivery & { texts: string[]; emailed: number[] } {
  const texts: string[] = []
  const emailed: number[] = []
  return {
    texts,
    emailed,
    takeChoice: vi.fn(async () => 'b1'),
    person: vi.fn(async () => ({ phone: '+15555550123', language: 'en' as const, business: 'LAMO Distributor', host: 'portal.example.com' })),
    sendText: vi.fn(async (_businessId: string, _phone: string, text: string) => {
      texts.push(text)
      return true
    }),
    sendEmail: vi.fn(async () => void emailed.push(1)),
    ...over,
  }
}

const hash = 'f'.repeat(56)
const request = { userId: 'u1', email: 'Ana@Example.com', code: '123456', tokenHash: hash }

describe('delivering a sign-in code', () => {
  it('texts it, in the person’s language, when they chose text and have a phone', async () => {
    const deps = delivery()
    expect(await deliverSignInCode(deps, request)).toBe('text')
    expect(deps.texts).toEqual([`Use verification code 123456 for LAMO Distributor\nOr tap to sign in: https://portal.example.com/in#${hash}\n\n@portal.example.com #123456`])
    expect(deps.emailed).toEqual([])
    expect(deps.takeChoice).toHaveBeenCalledWith('ana@example.com')
  })

  it('texts the code alone when there is no token for a link, or no address for the business', async () => {
    const noToken = delivery()
    await deliverSignInCode(noToken, { userId: 'u1', email: 'ana@example.com', code: '123456' })
    expect(noToken.texts[0]).not.toContain('tap')
    const noHost = delivery({ person: vi.fn(async () => ({ phone: '+15555550123', language: 'en' as const, business: 'LAMO' })) })
    await deliverSignInCode(noHost, request)
    expect(noHost.texts).toEqual(['Use verification code 123456 for LAMO'])
  })

  it('emails it when they chose email (no choice kept)', async () => {
    const deps = delivery({ takeChoice: vi.fn(async () => undefined) })
    expect(await deliverSignInCode(deps, request)).toBe('email')
    expect(deps.emailed).toEqual([1])
    expect(deps.person).not.toHaveBeenCalled()
  })

  it('emails it when the account has no phone for that business', async () => {
    const deps = delivery({ person: vi.fn(async () => ({ language: 'es' as const, business: 'LAMO Distributor' })) })
    expect(await deliverSignInCode(deps, request)).toBe('email')
    expect(deps.texts).toEqual([])
  })

  it('emails it when the person is not of that business', async () => {
    const deps = delivery({ person: vi.fn(async () => undefined) })
    expect(await deliverSignInCode(deps, request)).toBe('email')
  })

  it('emails it when the text cannot go (no texting number, a number that sent STOP, Votel down)', async () => {
    const noNumber = delivery({ sendText: vi.fn(async () => false) })
    expect(await deliverSignInCode(noNumber, request)).toBe('email')
    const refused = delivery({ sendText: vi.fn(async () => Promise.reject(new Error('Votel did not send the text: Opted out'))) })
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await deliverSignInCode(refused, request)).toBe('email')
    expect(refused.emailed).toEqual([1])
  })

  it('emails it when the kept choice cannot be read: a code must never wait on it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const deps = delivery({ takeChoice: vi.fn(async () => Promise.reject(new Error('down'))) })
    expect(await deliverSignInCode(deps, request)).toBe('email')
  })
})
