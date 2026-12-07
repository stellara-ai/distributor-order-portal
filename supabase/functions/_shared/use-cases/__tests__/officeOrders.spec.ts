import { beforeEach, describe, expect, it } from 'vitest'

import { noDeliveryTimes } from '../../core/delivery.ts'
import type { PastOrder } from '../../core/order.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { addLine, answerCancel, cancelOrderByBusiness, confirmOrder, editLine, handleLook, moveDelivery, type OfficeOrderStore, type OfficeSave, saveDeliveryTimes, undoConfirm } from '../officeOrders.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const milk = id(11)
const oat = id(12)
const basil = id(21)
const now = '2026-11-26T15:00:00Z'

const sent: PastOrder = {
  reference: '1001',
  locationId: id(1),
  placedBy: { name: 'Ana', email: 'ana@example.com' },
  sentAt: '2026-11-26T14:00:00Z',
  deliveryDate: '2026-11-27',
  status: 'sent',
  revision: 3,
  note: '',
  lines: [{ productId: milk, name: { en: 'Milk', es: 'Leche' }, unit: { en: '', es: '' }, unitPrice: 900, quantity: 2000 }],
  requests: [{ id: basil, text: 'Basil', quantity: 1000, unitPrice: null }],
}
const seen = { reference: '1001', revision: 3 }
const asked = { ...sent, cancelRequest: { at: now, by: 'Ana' } }

let saves: OfficeSave[]
let calls: unknown[][]
let stored: PastOrder | undefined
let store: OfficeOrderStore
let otherRules = { cancelOtherWords: false, correctionOtherWords: true }

beforeEach(() => {
  saves = []
  calls = []
  otherRules = { cancelOtherWords: false, correctionOtherWords: true }
  stored = sent
  store = {
    business: async () => ({ today: '2026-11-26', deliveryWeekdays: [0, 1, 2, 3, 4, 5, 6], otherRules, language: 'en' }),
    order: async (reference) => (reference === '1001' ? stored : undefined),
    product: async (_location, productId) => {
      if (productId === oat) return { productId: oat, name: { en: 'Oat', es: 'Avena' }, unit: { en: '', es: '' }, unitPrice: null }
      return productId === milk ? { productId: milk, name: { en: 'Milk', es: 'Leche' }, unit: { en: '', es: '' }, unitPrice: 1250 } : undefined
    },
    save: async (save) => void saves.push(save),
    confirm: async (...call) => void calls.push(['confirm', ...call]),
    undo: async (...call) => void calls.push(['undo', ...call]),
    correct: async (...call) => void calls.push(['correct', ...call]),
    saveDeliveryTimes: async (...call) => void calls.push(['times', ...call]),
    handleLook: async (...call) => void calls.push(['look', ...call]),
  }
})

const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))
const request = { kind: 'request', requestId: basil }
const product = { kind: 'product', productId: milk }

describe('changing a line', () => {
  it('prices something written in, for that order only', async () => {
    await editLine(store, { ...seen, edit: { target: request, quantity: 1000, unitPrice: 350, savePriceForClient: true } }, now)
    expect(saves[0]).toMatchObject({ action: 'edit_line', seen: sent, order: { requests: [{ id: basil, unitPrice: 350 }] } })
    expect(saves[0]).not.toHaveProperty('price')
  })

  it("keeps a catalog price for the client only when asked", async () => {
    stored = { ...sent, lines: [{ ...sent.lines[0]!, unitPrice: null }] }
    const edit = { target: product, quantity: 2000, unitPrice: 800 }
    await editLine(store, { ...seen, edit }, now)
    await editLine(store, { ...seen, edit: { ...edit, savePriceForClient: true } }, now)
    expect(saves.map((save) => save.price)).toEqual([undefined, { productId: milk, unitPrice: 800 }])
  })

  it('keeps what the kitchen asked for', async () => {
    await editLine(store, { ...seen, edit: { target: product, quantity: 0, reason: 'outOfStock' } }, now)
    expect(saves[0]?.order.lines[0]).toMatchObject({ quantity: 0, change: { originalQuantity: 2000, reason: 'outOfStock', changedAt: now } })
  })

  it.each([
    ['a price where there is one', 'invalid', sent, { target: product, quantity: 2000, unitPrice: 1 }],
    ['removing without a reason', 'invalid', sent, { target: product, quantity: 0 }],
    ['a price of zero', 'invalid', sent, { target: request, quantity: 1000, unitPrice: 0 }],
    ['a line that is not on it', 'invalid', sent, { target: { kind: 'product', productId: oat }, quantity: 1000 }],
    ['an older version', 'stale', { ...sent, revision: 4 }, { target: product, quantity: 1000 }],
    ['a delivered order', 'closed', { ...sent, status: 'delivered' as const }, { target: product, quantity: 1000 }],
    ['while the kitchen asks to cancel', 'closed', asked, { target: product, quantity: 1000 }],
    ['an order of another business', 'not_allowed', undefined, { target: product, quantity: 1000 }],
  ])('refuses %s', async (_what, wanted, order, edit) => {
    stored = order
    expect(await refusal(editLine(store, { ...seen, edit }, now))).toBe(wanted)
    expect(saves).toEqual([])
  })
})

describe('adding a line', () => {
  it("sends a substitute at the business's own price", async () => {
    stored = { ...sent, lines: [], requests: sent.requests }
    await addLine(store, { ...seen, line: { product: { kind: 'catalog', productId: milk }, quantity: 1000, substitutes: request } }, now)
    expect(saves[0]?.order).toMatchObject({
      lines: [{ productId: milk, unitPrice: 1250, added: { at: now, substitutes: basil } }],
      requests: [{ id: basil, quantity: 0, change: { reason: 'substitution' } }],
    })
  })

  it('takes a price only for a product without one', async () => {
    await addLine(store, { ...seen, line: { product: { kind: 'catalog', productId: oat }, quantity: 1000, unitPrice: 700, savePriceForClient: true } }, now)
    expect(saves[0]).toMatchObject({ price: { productId: oat, unitPrice: 700 } })
    stored = { ...sent, lines: [] }
    expect(await refusal(addLine(store, { ...seen, line: { product: { kind: 'catalog', productId: milk }, quantity: 1000, unitPrice: 1 } }, now))).toBe('invalid')
  })

  it('writes in a product, without a price until the office gives one', async () => {
    await addLine(store, { ...seen, line: { product: { kind: 'new', name: ' Saffron ' }, quantity: 1000 } }, now)
    expect(saves[0]?.order.requests[1]).toMatchObject({ text: 'Saffron', quantity: 1000, added: { at: now } })
  })

  it('refuses a product the business does not list', async () => {
    expect(await refusal(addLine(store, { ...seen, line: { product: { kind: 'catalog', productId: id(99) }, quantity: 1000 } }, now))).toBe('invalid')
  })
})

describe('the rest', () => {
  it('cancels or keeps an order the kitchen asked to cancel', async () => {
    stored = asked
    await answerCancel(store, { ...seen, cancel: true }, now)
    await answerCancel(store, { ...seen, cancel: false }, now)
    expect(saves.map(({ action, order }) => [action, order.status])).toEqual([['cancel_order', 'canceled'], ['keep_order', 'sent']])
    stored = sent
    expect(await refusal(answerCancel(store, { ...seen, cancel: true }, now))).toBe('closed')
  })

  it('cancels a sent order itself, saying why or not, and refuses a reason too long', async () => {
    stored = sent
    await cancelOrderByBusiness(store, { ...seen, reason: ' Out of stock ' })
    await cancelOrderByBusiness(store, { ...seen, reason: '  ' })
    await cancelOrderByBusiness(store, seen)
    expect(saves.map(({ action, order }) => [action, order.status, order.cancelReason])).toEqual([
      ['office_cancel', 'canceled', 'Out of stock'],
      ['office_cancel', 'canceled', undefined],
      ['office_cancel', 'canceled', undefined],
    ])
    expect(await refusal(cancelOrderByBusiness(store, { ...seen, reason: 'x'.repeat(201) }))).toBe('invalid')
  })

  it('cancels with Other and no words only where the business allows it', async () => {
    stored = sent
    await cancelOrderByBusiness(store, { ...seen, reason: '', other: true })
    expect(saves[0]?.order.cancelReason).toBeUndefined()
    otherRules = { cancelOtherWords: true, correctionOtherWords: true }
    expect(await refusal(cancelOrderByBusiness(store, { ...seen, reason: ' ', other: true }))).toBe('invalid')
    await cancelOrderByBusiness(store, { ...seen, reason: 'Closed for a holiday', other: true })
    expect(saves.at(-1)?.order.cancelReason).toBe('Closed for a holiday')
  })

  it('moves the day, keeping the one asked for, and to the same day does nothing', async () => {
    await moveDelivery(store, { ...seen, day: '2026-11-28' }, now)
    await moveDelivery(store, { ...seen, day: '2026-11-27' }, now)
    expect(saves).toHaveLength(1)
    expect(saves[0]?.order).toMatchObject({ deliveryDate: '2026-11-28', moved: { from: '2026-11-27', at: now } })
    expect(await refusal(moveDelivery(store, { ...seen, day: '2026-11-20' }, now))).toBe('invalid')
  })

  it('invoices what the office saw, and only with something priced', async () => {
    await confirmOrder(store, seen)
    expect(calls).toEqual([['confirm', '1001', 3]])
    stored = { ...sent, revision: 4 }
    expect(await refusal(confirmOrder(store, seen))).toBe('stale')
    stored = { ...sent, lines: [] }
    expect(await refusal(confirmOrder(store, seen))).toBe('not_invoiceable')
    stored = asked
    expect(await refusal(confirmOrder(store, seen))).toBe('not_invoiceable')
    expect(calls).toHaveLength(1)
  })

  it('leaves the time to undo to the database', async () => {
    await undoConfirm(store, { reference: '1001', confirmedAt: '2026-11-26T15:00:00.123456+00:00' })
    expect(calls).toEqual([['undo', '1001', '2026-11-26T15:00:00.123456+00:00']])
  })

  it('saves the delivery times whole, and none that end before they start', async () => {
    await saveDeliveryTimes(store, noDeliveryTimes)
    expect(calls).toEqual([['times', noDeliveryTimes]])
    const wrong = { ...noDeliveryTimes, exact: { offered: true, from: '18:00', to: '06:00' } }
    expect(await refusal(saveDeliveryTimes(store, wrong))).toBe('invalid')
  })

  it('answers nobody outside the office', async () => {
    store.business = async () => {
      throw new RefusedError('not_allowed')
    }
    expect(await refusal(editLine(store, { ...seen, edit: { target: product, quantity: 1000 } }, now))).toBe('not_allowed')
    expect(await refusal(confirmOrder(store, seen))).toBe('not_allowed')
    expect(await refusal(moveDelivery(store, { ...seen, day: '2026-11-28' }, now))).toBe('not_allowed')
  })
})

describe('marking what needed a look handled', () => {
  it('marks the order the office can read, and changes nothing on it', async () => {
    expect(await handleLook(store, { reference: '1001' })).toEqual({ reference: '1001' })
    expect(calls).toEqual([['look', '1001']])
    expect(saves).toEqual([])
  })

  it('refuses an order the office cannot read, and anything but a reference', async () => {
    expect(await refusal(handleLook(store, { reference: '9999' }))).toBe('not_allowed')
    expect(await refusal(handleLook(store, { reference: '' }))).toBe('invalid')
    expect(calls).toEqual([])
  })
})
