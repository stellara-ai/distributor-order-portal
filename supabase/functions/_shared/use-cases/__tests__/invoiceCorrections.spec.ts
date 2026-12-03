import { beforeEach, describe, expect, it } from 'vitest'

import type { PastOrder } from '../../core/order.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { correctInvoice, reissueInvoice } from '../invoiceCorrections.ts'
import type { OfficeOrderStore } from '../officeOrders.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const invoiced: PastOrder = {
  reference: '1001',
  locationId: id(1),
  placedBy: { name: 'Ana', email: 'ana@example.com' },
  sentAt: '2026-11-26T14:00:00Z',
  deliveryDate: '2026-11-27',
  status: 'delivered',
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

beforeEach(() => {
  calls = []
  stored = invoiced
  store = {
    business: async () => ({ today: '2026-11-26', deliveryWeekdays: [0, 1, 2, 3, 4, 5, 6] }),
    order: async (reference) => (reference === '1001' ? stored : undefined),
    product: async () => undefined,
    save: async () => undefined,
    confirm: async () => undefined,
    undo: async () => undefined,
    correct: async (...call) => void calls.push(['correct', ...call]),
    reissue: async (...call) => void calls.push(['reissue', ...call]),
    saveDeliveryTimes: async () => undefined,
  }
})

const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))

describe('correcting an invoice', () => {
  it('opens a delivered, invoiced order again, saying why', async () => {
    await correctInvoice(store, { reference: '1001', revision: 5, reason: '  Wrong price  ' })
    expect(calls).toEqual([['correct', '1001', 5, 'Wrong price', undefined]])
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

  it('changes nothing when asked again while already open', async () => {
    stored = { ...invoiced, correcting }
    await correctInvoice(store, { reference: '1001', revision: 6, reason: 'Again' })
    expect(calls).toEqual([])
  })
})

describe('reissuing a corrected invoice', () => {
  it('reissues the order being corrected', async () => {
    stored = { ...invoiced, correcting }
    await reissueInvoice(store, { reference: '1001', revision: 5 })
    expect(calls).toEqual([['reissue', '1001', 5]])
  })

  it('refuses one with nothing priced to invoice', async () => {
    stored = { ...invoiced, correcting, lines: [{ ...invoiced.lines[0]!, unitPrice: null }] }
    expect(await refusal(reissueInvoice(store, { reference: '1001', revision: 5 }))).toBe('not_invoiceable')
  })

  it('changes nothing for an order not being corrected (a repeated press)', async () => {
    await reissueInvoice(store, { reference: '1001', revision: 5 })
    expect(calls).toEqual([])
  })
})
