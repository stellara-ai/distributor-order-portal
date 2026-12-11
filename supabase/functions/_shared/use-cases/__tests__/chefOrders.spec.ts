import { beforeEach, describe, expect, it, vi } from 'vitest'

import { noDeliveryTimes } from '../../core/delivery.ts'
import type { PastOrder } from '../../core/order.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { askToCancel, changeOrder, type ChefOrderStore, type ChefSave, submitOrder } from '../chefOrders.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const kitchen = id(1)
const milk = id(11)
const eggs = id(12)
const now = '2026-11-26T15:00:00Z'

const sent: PastOrder = {
  reference: '1001',
  locationId: kitchen,
  placedBy: { name: 'Ana', email: 'ana@example.com' },
  sentAt: '2026-11-26T14:00:00Z',
  deliveryDate: '2026-11-27',
  status: 'sent',
  revision: 1,
  note: '',
  lines: [{ productId: milk, name: { en: 'Milk', es: 'Leche' }, unit: { en: '', es: '' }, unitPrice: 900, quantity: 2000 }],
  requests: [],
}
const submission = {
  submitKey: id(2),
  locationId: kitchen,
  deliveryDate: '2026-11-27',
  deliveryTime: null,
  note: '',
  lines: [{ productId: milk, quantity: 2000 }],
  requests: [{ id: id(21), text: ' Basil ', quantity: 1000 }],
}
const change = { ...submission, reference: '1001', revision: 1, requests: [] }

let saves: ChefSave[]
let stored: PastOrder | undefined
let store: ChefOrderStore

beforeEach(() => {
  saves = []
  stored = sent
  store = {
    place: vi.fn(async (locationId) =>
      locationId === kitchen ? { person: { name: 'Luis', email: 'luis@example.com' }, today: '2026-11-26', deliveryWeekdays: [0, 1, 2, 3, 4, 5, 6] as const, deliveryTimes: noDeliveryTimes } : undefined,
    ) as ChefOrderStore['place'],
    products: async (_location, ids) =>
      [
        { productId: milk, name: { en: 'Milk', es: 'Leche' }, unit: { en: 'Case', es: 'Caja' }, unitPrice: 1250 },
        { productId: eggs, name: { en: 'Eggs', es: 'Huevos' }, unit: { en: '', es: '' }, unitPrice: null },
      ].filter((product) => ids.includes(product.productId)),
    order: async (_location, reference) => (reference === '1001' ? stored : undefined),
    submitted: async () => undefined,
    save: async (save) => {
      saves.push(save)
      return '1001'
    },
  }
})

const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))

describe('sending an order', () => {
  it("takes every price and name from the business, never from the screen", async () => {
    const tampered = { ...submission, lines: [{ productId: milk, quantity: 2000, unitPrice: 1, name: 'Free milk' }], placedBy: { name: 'Someone' }, requests: [{ ...submission.requests[0], unitPrice: 1 }] }
    await submitOrder(store, tampered)
    expect(saves).toEqual([
      {
        action: 'submit_order',
        locationId: kitchen,
        submitKey: submission.submitKey,
        order: {
          deliveryDate: '2026-11-27',
          revision: 1,
          note: '',
          lines: [{ productId: milk, name: { en: 'Milk', es: 'Leche' }, unit: { en: 'Case', es: 'Caja' }, unitPrice: 1250, quantity: 2000 }],
          requests: [{ id: id(21), text: 'Basil', quantity: 1000 }],
        },
      },
    ])
  })

  it('names the favorite it was sent from, so its card can say when it was last ordered', async () => {
    await submitOrder(store, { ...submission, favoriteId: id(40) })
    expect(saves[0]?.favoriteId).toBe(id(40))
  })

  it('refuses a favorite that is not an id', async () => {
    expect(await refusal(submitOrder(store, { ...submission, favoriteId: 'not-an-id' }))).toBe('invalid')
  })

  it('keeps a product without a price unpriced', async () => {
    await submitOrder(store, { ...submission, lines: [{ productId: eggs, quantity: 1000 }] })
    expect(saves[0]?.order.lines[0]?.unitPrice).toBeNull()
  })

  it('gives the order already made when the same send arrives again', async () => {
    store.submitted = async () => sent
    expect(await submitOrder(store, submission)).toBe(sent)
    expect(saves).toEqual([])
  })

  it.each([
    ['nothing on it', { lines: [], requests: [] }],
    ['a quantity below one thousandth', { lines: [{ productId: milk, quantity: 0.5 }] }],
    ['a quantity of zero', { lines: [{ productId: milk, quantity: 0 }] }],
    ['a negative quantity', { lines: [{ productId: milk, quantity: -1000 }] }],
    ['a product twice', { lines: [submission.lines[0], submission.lines[0]] }],
    ['a product the business does not list', { lines: [{ productId: id(99), quantity: 1000 }] }],
    ['a day that has passed', { deliveryDate: '2026-11-25' }],
    ['today', { deliveryDate: '2026-11-26' }],
    ['a day too far ahead', { deliveryDate: '2027-03-01' }],
    ['a time the office does not offer', { deliveryTime: { kind: 'period', period: 'morning' } }],
    ['a note too long', { note: 'x'.repeat(501) }],
    ['a key that is not one', { submitKey: 'again' }],
  ])('refuses %s', async (_what, changes) => {
    expect(await refusal(submitOrder(store, { ...submission, ...changes }))).toBe('invalid')
    expect(saves).toEqual([])
  })

  it('refuses a location the person may not order for', async () => {
    expect(await refusal(submitOrder(store, { ...submission, locationId: id(5) }))).toBe('not_allowed')
    expect(saves).toEqual([])
  })
})

describe('changing a sent order', () => {
  it('keeps the price it was ordered at, and prices what is added today', async () => {
    await changeOrder(store, { ...change, lines: [{ productId: milk, quantity: 3000 }, { productId: eggs, quantity: 1000 }] }, now)
    expect(saves[0]).toMatchObject({ action: 'change_order', seen: 1, submitKey: change.submitKey })
    expect(saves[0]?.order).toMatchObject({ revision: 2, lines: [{ productId: milk, unitPrice: 900, quantity: 3000 }, { productId: eggs, unitPrice: null }], chefChange: { at: now, by: 'Luis' } })
  })

  it('keeps a day already on the order, even once it can no longer be asked for', async () => {
    stored = { ...sent, deliveryDate: '2026-11-26' }
    await changeOrder(store, { ...change, deliveryDate: '2026-11-26', note: 'back door' }, now)
    expect(saves).toHaveLength(1)
  })

  it.each([
    ['an older version', 'stale', { ...sent, revision: 2 }],
    ['an invoiced order', 'closed', { ...sent, status: 'confirmed' as const, confirmedAt: now }],
    ['one asked to be canceled', 'closed', { ...sent, cancelRequest: { at: now, by: 'Ana' } }],
    ['an order of another location', 'not_allowed', undefined],
  ])('refuses %s', async (_what, wanted, order) => {
    stored = order
    expect(await refusal(changeOrder(store, { ...change, note: 'x' }, now))).toBe(wanted)
    expect(saves).toEqual([])
  })

  it('refuses to leave nothing on it', async () => {
    expect(await refusal(changeOrder(store, { ...change, lines: [] }, now))).toBe('invalid')
  })
})

describe('asking to cancel', () => {
  const ask = { locationId: kitchen, reference: '1001', cancel: true }

  it('says who asked and when, and changes nothing the second time', async () => {
    await askToCancel(store, ask, now)
    expect(saves[0]).toMatchObject({ action: 'ask_to_cancel', seen: 1, order: { cancelRequest: { at: now, by: 'Luis' }, revision: 2 } })
    stored = { ...sent, revision: 2, cancelRequest: { at: now, by: 'Luis' } }
    await askToCancel(store, ask, now)
    expect(saves).toHaveLength(1)
  })

  it('can be taken back until the office answers', async () => {
    stored = { ...sent, revision: 2, cancelRequest: { at: now, by: 'Luis' } }
    await askToCancel(store, { ...ask, cancel: false }, now)
    expect(saves[0]).toMatchObject({ action: 'withdraw_cancel', seen: 2 })
    expect(saves[0]?.order).not.toHaveProperty('cancelRequest')
  })

  it('is refused once invoiced', async () => {
    stored = { ...sent, status: 'confirmed', confirmedAt: now }
    expect(await refusal(askToCancel(store, ask, now))).toBe('closed')
  })
})
