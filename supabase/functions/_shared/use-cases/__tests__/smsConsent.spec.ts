import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import type { SmsConsentKind } from '../../core/smsConsent.ts'
import { type ConsentAnswer, type MyConsentStore, mySmsConsent, optIn, type PublicConsentStore, setMySmsConsent } from '../smsConsent.ts'

const mercado = { id: 'b1', name: 'Mercado Fresco' }

function publicStore(business: typeof mercado | null = mercado) {
  return { businessAt: vi.fn(async () => business ?? undefined), record: vi.fn<PublicConsentStore['record']>(async () => undefined) }
}

describe('the public opt-in page', () => {
  it('keeps a yes for each box ticked, with the words built from the business’s own name', async () => {
    const store = publicStore()
    expect(await optIn(store, { host: 'portal.example.com', phone: '(786) 555-0142', orders: true, marketing: false, language: 'es' })).toEqual({ recorded: ['orders'] })
    expect(store.businessAt).toHaveBeenCalledWith('portal.example.com')
    const [business, answers] = store.record.mock.calls[0]!
    expect(business).toBe('b1')
    expect(answers).toEqual([expect.objectContaining({ phone: '+17865550142', kind: 'orders', granted: true, language: 'es' })])
    expect(answers[0]!.wording).toContain('Mercado Fresco')
  })

  it('finds the business without the port', async () => {
    const store = publicStore()
    await optIn(store, { host: 'localhost:5173', phone: '7865550142', orders: true, marketing: true, language: 'en' })
    expect(store.businessAt).toHaveBeenCalledWith('localhost')
    expect(store.record.mock.calls[0]![1].map((answer: ConsentAnswer) => answer.kind)).toEqual(['orders', 'marketing'])
  })

  it.each([
    ['no box ticked', { host: 'portal.example.com', phone: '7865550142', orders: false, marketing: false, language: 'en' }],
    ['a number that is not a US one', { host: 'portal.example.com', phone: '+44 20 7946 0958', orders: true, marketing: false, language: 'en' }],
    ['a strange address', { host: 'portal example', phone: '7865550142', orders: true, marketing: false, language: 'en' }],
  ])('refuses %s', async (_, input) => {
    const store = publicStore()
    await expect(optIn(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.record).not.toHaveBeenCalled()
  })

  it('never keeps words sent by the page', async () => {
    const store = publicStore()
    await optIn(store, { host: 'portal.example.com', phone: '7865550142', orders: true, marketing: false, language: 'en', wording: 'anything' })
    expect(store.record.mock.calls[0]![1][0]!.wording).toContain('Mercado Fresco')
  })

  it('refuses at an address that is no business’s', async () => {
    const store = publicStore(null)
    await expect(optIn(store, { host: 'nowhere.example.com', phone: '7865550142', orders: true, marketing: false, language: 'en' })).rejects.toBeInstanceOf(RefusedError)
    expect(store.record).not.toHaveBeenCalled()
  })
})

function myStore(phone: string | undefined, kept: { phone: string; kind: SmsConsentKind; granted: boolean }[] = []) {
  const store = {
    me: vi.fn<MyConsentStore['me']>(async () => ({ membershipId: 'm1', businessId: 'b1', businessName: 'Mercado Fresco', phone })),
    latest: vi.fn(async () => kept),
    record: vi.fn<MyConsentStore['record']>(async (_me, answer) => {
      kept = [{ phone: answer.phone, kind: answer.kind, granted: answer.granted }, ...kept.filter((row) => !(row.phone === answer.phone && row.kind === answer.kind))]
    }),
    setPhone: vi.fn<MyConsentStore['setPhone']>(async () => undefined),
  }
  return store
}

describe('a signed-in person’s own text messages', () => {
  it('starts from the phone on their account, with nothing agreed', async () => {
    expect(await mySmsConsent(myStore('786-555-0142'))).toEqual({ phone: '+17865550142', orders: false, marketing: false, business: 'Mercado Fresco', answered: false })
    expect(await mySmsConsent(myStore(undefined))).toEqual({ phone: undefined, orders: false, marketing: false, business: 'Mercado Fresco', answered: false })
  })

  it('agrees for one kind and withdraws it, each kept with its words', async () => {
    const store = myStore('7865550142')
    expect(await setMySmsConsent(store, { phone: '7865550142', kind: 'orders', granted: true, language: 'en' })).toMatchObject({ orders: true, marketing: false, answered: true })
    expect(store.record).toHaveBeenLastCalledWith({ membershipId: 'm1', businessId: 'b1', businessName: 'Mercado Fresco', phone: '7865550142' }, expect.objectContaining({ kind: 'orders', granted: true, wording: expect.stringContaining('Mercado Fresco') }))
    expect(await setMySmsConsent(store, { phone: '7865550142', kind: 'orders', granted: false, language: 'en' })).toMatchObject({ orders: false })
    expect(store.record).toHaveBeenCalledTimes(2)
  })

  it('makes the number they give the phone on their account, so their sign-in codes go there too', async () => {
    const none = myStore(undefined)
    await setMySmsConsent(none, { phone: '(786) 555-0142', kind: 'orders', granted: true, language: 'en' })
    expect(none.setPhone).toHaveBeenCalledWith('m1', '+17865550142')
    const other = myStore('+13055550100')
    await setMySmsConsent(other, { phone: '7865550142', kind: 'orders', granted: false, language: 'en' })
    expect(other.setPhone).toHaveBeenCalledWith('m1', '+17865550142')
    const same = myStore('786-555-0142')
    await setMySmsConsent(same, { phone: '7865550142', kind: 'orders', granted: true, language: 'en' })
    expect(same.setPhone).not.toHaveBeenCalled()
  })

  it('keeps nothing when asked for what already holds', async () => {
    const store = myStore('7865550142', [{ phone: '+17865550142', kind: 'orders', granted: true }])
    await setMySmsConsent(store, { phone: '7865550142', kind: 'orders', granted: true, language: 'en' })
    await setMySmsConsent(store, { phone: '7865550142', kind: 'marketing', granted: false, language: 'en' })
    expect(store.record).not.toHaveBeenCalled()
  })

  it('refuses someone who is no longer a member, and a number that is not a US one', async () => {
    const gone = { ...myStore(undefined), me: vi.fn(async () => undefined) }
    await expect(mySmsConsent(gone)).rejects.toBeInstanceOf(RefusedError)
    await expect(setMySmsConsent(gone, { phone: '7865550142', kind: 'orders', granted: true, language: 'en' })).rejects.toBeInstanceOf(RefusedError)
    await expect(setMySmsConsent(myStore(undefined), { phone: '12345', kind: 'orders', granted: true, language: 'en' })).rejects.toBeInstanceOf(RefusedError)
  })
})
