import { beforeEach, describe, expect, it } from 'vitest'

import type { PastOrder } from '../../core/order.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { correctInvoice } from '../invoiceCorrections.ts'
import type { OfficeOrderStore } from '../officeOrders.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const invoiced: PastOrder = {
  reference: '1001',
  locationId: id(1),
  placedBy: { name: 'Ana', email: 'ana@example.com' },
  sentAt: '2026-11-26T14:00:00Z',
  deliveryDate: '2026-11-27',
  status: 'confirmed',
  revision: 5,
  note: '',
  lines: [{ productId: id(11), name: { en: 'Milk', es: 'Leche' }, unit: { en: '', es: '' }, unitPrice: 900, quantity: 2000 }],
  requests: [],
  invoice: { number: '56', path: 'b/l/i/56.pdf' },
}
const correcting = { invoiceId: id(9), number: '56', method: 'void_and_replace' as const, reason: 'Wrong price' }

let calls: unknown[][]
let stored: PastOrder | undefined
let store: OfficeOrderStore
let otherRules = { cancelOtherWords: false, correctionOtherWords: true }

beforeEach(() => {
  calls = []
  stored = invoiced
  otherRules = { cancelOtherWords: false, correctionOtherWords: true }
  store = {
    business: async () => ({ today: '2026-11-26', deliveryWeekdays: [0, 1, 2, 3, 4, 5, 6], otherRules, language: 'es' }),
    order: async (reference) => (reference === '1001' ? stored : undefined),
    product: async () => undefined,
    save: async () => undefined,
    confirm: async () => undefined,
    undo: async () => undefined,
    correct: async (...call) => void calls.push(['correct', ...call]),
    saveDeliveryTimes: async () => undefined,
    handleLook: async () => undefined,
  }
})

const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))

describe('correcting an invoice', () => {
  it('opens an invoiced order again, saying why', async () => {
    await correctInvoice(store, { reference: '1001', revision: 5, reason: '  Wrong price  ' })
    expect(calls).toEqual([['correct', '1001', 5, 'Wrong price', undefined, undefined]])
  })

  it('passes the method chosen when the business asks each time', async () => {
    await correctInvoice(store, { reference: '1001', revision: 5, reason: 'Short', method: 'revise' })
    expect(calls[0]?.[4]).toBe('revise')
  })

  it('needs a reason, and refuses an order changed since it was read', async () => {
    expect(await refusal(correctInvoice(store, { reference: '1001', revision: 5, reason: '  ' }))).toBe('invalid')
    expect(await refusal(correctInvoice(store, { reference: '1001', revision: 4, reason: 'x' }))).toBe('stale')
    expect(calls).toEqual([])
  })

  it('takes Other alone only where the business allows it, in the business’s language', async () => {
    expect(await refusal(correctInvoice(store, { reference: '1001', revision: 5, reason: '', other: true }))).toBe('invalid')
    await correctInvoice(store, { reference: '1001', revision: 5, reason: ' Driver broke a box ', other: true })
    otherRules = { cancelOtherWords: false, correctionOtherWords: false }
    await correctInvoice(store, { reference: '1001', revision: 5, reason: '', other: true })
    expect(calls.map((call) => call[3])).toEqual(['Driver broke a box', 'Otro'])
    // Without Other, a reason is always needed.
    expect(await refusal(correctInvoice(store, { reference: '1001', revision: 5, reason: '' }))).toBe('invalid')
  })

  it('voids and cancels in one step, only when voiding', async () => {
    await correctInvoice(store, { reference: '1001', revision: 5, reason: 'Duplicate order', cancel: true })
    expect(calls).toEqual([['correct', '1001', 5, 'Duplicate order', undefined, true]])
    expect(await refusal(correctInvoice(store, { reference: '1001', revision: 5, reason: 'x', method: 'revise', cancel: true }))).toBe('invalid')
    expect(await refusal(correctInvoice(store, { reference: '1001', revision: 5, reason: 'x'.repeat(201), cancel: true }))).toBe('invalid')
  })

  it('changes nothing when asked again once voided and canceled', async () => {
    stored = { ...invoiced, status: 'canceled', revision: 6 }
    await correctInvoice(store, { reference: '1001', revision: 5, reason: 'Duplicate order', cancel: true })
    expect(calls).toEqual([])
  })

  it('refuses a delivered order: it is final', async () => {
    stored = { ...invoiced, status: 'delivered' }
    expect(await refusal(correctInvoice(store, { reference: '1001', revision: 5, reason: 'Found later' }))).toBe('closed')
    expect(calls).toEqual([])
  })

  it('changes nothing when asked again while already open', async () => {
    stored = { ...invoiced, correcting }
    await correctInvoice(store, { reference: '1001', revision: 6, reason: 'Again' })
    expect(calls).toEqual([])
  })
})
