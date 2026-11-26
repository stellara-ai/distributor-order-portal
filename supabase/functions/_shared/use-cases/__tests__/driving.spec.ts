import { describe, expect, it, vi } from 'vitest'

import type { PastOrder } from '../../core/order.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { type DriverStore, invoiceOrder, setLoaded, setStopOrder } from '../driving.ts'

const a = '7f1c1f0e-1d2a-4c55-9a3e-2f0a6b8d9c01'
const b = '7f1c1f0e-1d2a-4c55-9a3e-2f0a6b8d9c02'

const priced: PastOrder = {
  reference: '1001',
  locationId: a,
  placedBy: { name: 'Ana', email: 'ana@example.com' },
  sentAt: '2026-11-26T14:00:00Z',
  deliveryDate: '2026-11-27',
  status: 'sent',
  revision: 3,
  note: '',
  lines: [{ productId: b, name: { en: 'Milk', es: 'Leche' }, unit: { en: '', es: '' }, unitPrice: 900, quantity: 2000 }],
  requests: [],
}

function storeWith(order: PastOrder | undefined, overrides: Partial<DriverStore> = {}) {
  return {
    setLoaded: vi.fn(async (items: string[]) => items.length),
    order: vi.fn(async (reference: string) => (reference === order?.reference ? order : undefined)),
    invoice: vi.fn(async () => undefined),
    setStopOrder: vi.fn(async () => undefined),
    ...overrides,
  }
}

const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))

describe('putting lines on the truck', () => {
  it('passes each line once, and says how many changed', async () => {
    const store = storeWith(priced)
    await expect(setLoaded(store, { items: [a, b, a], loaded: true })).resolves.toEqual({ changed: 2 })
    expect(store.setLoaded).toHaveBeenCalledWith([a, b], true)
  })

  it('refuses anything but a list of line ids and a yes or no', async () => {
    const store = storeWith(priced)
    for (const input of [undefined, { items: [], loaded: true }, { items: ['tomatoes'], loaded: true }, { items: [a], loaded: 'yes' }]) {
      await expect(setLoaded(store, input)).rejects.toBeInstanceOf(RefusedError)
    }
    expect(store.setLoaded).not.toHaveBeenCalled()
  })

  it("passes on the database's refusal for someone who is not the business's", async () => {
    const store = storeWith(priced, { setLoaded: vi.fn(async () => Promise.reject(new RefusedError('not_allowed'))) })
    await expect(setLoaded(store, { items: [a], loaded: false })).rejects.toMatchObject({ refusal: 'not_allowed' })
  })
})

describe('invoicing at the door', () => {
  it('invoices an order as it was seen', async () => {
    const store = storeWith(priced)
    await expect(invoiceOrder(store, { reference: '1001', revision: 3 })).resolves.toEqual({ reference: '1001' })
    expect(store.invoice).toHaveBeenCalledWith('1001', 3)
  })

  it('refuses an order with a line still without a price: only the office sets prices', async () => {
    const store = storeWith({ ...priced, requests: [{ id: a, text: 'Basil', quantity: 1000, unitPrice: null }] })
    expect(await refusal(invoiceOrder(store, { reference: '1001', revision: 3 }))).toBe('not_invoiceable')
    expect(store.invoice).not.toHaveBeenCalled()
  })

  it('refuses an order changed since it was seen, one it cannot read, and one the kitchen asked to cancel', async () => {
    expect(await refusal(invoiceOrder(storeWith(priced), { reference: '1001', revision: 2 }))).toBe('stale')
    expect(await refusal(invoiceOrder(storeWith(priced), { reference: '9999', revision: 3 }))).toBe('not_allowed')
    expect(await refusal(invoiceOrder(storeWith({ ...priced, cancelRequest: { at: '2026-11-26T15:00:00Z', by: 'Ana' } }), { reference: '1001', revision: 3 }))).toBe('not_invoiceable')
  })

  it('changes nothing more for an order already invoiced, and passes on a driver the business does not allow', async () => {
    const confirmed = storeWith({ ...priced, status: 'confirmed' })
    await invoiceOrder(confirmed, { reference: '1001', revision: 1 })
    expect(confirmed.invoice).toHaveBeenCalled()
    const refused = storeWith(priced, { invoice: vi.fn(async () => Promise.reject(new RefusedError('not_allowed'))) })
    expect(await refusal(invoiceOrder(refused, { reference: '1001', revision: 3 }))).toBe('not_allowed')
  })
})

describe("the driver's order of stops", () => {
  it('keeps each place once, in the order given', async () => {
    const store = storeWith(priced)
    await expect(setStopOrder(store, { day: '2026-11-27', locations: [b, a, b] })).resolves.toEqual({ day: '2026-11-27' })
    expect(store.setStopOrder).toHaveBeenCalledWith('2026-11-27', [b, a])
  })

  it('refuses a day or a place that is not one', async () => {
    const store = storeWith(priced)
    for (const input of [{ day: 'tomorrow', locations: [a] }, { day: '2026-11-27', locations: ['Coral Gables'] }, undefined]) {
      expect(await refusal(setStopOrder(store, input))).toBe('invalid')
    }
    expect(store.setStopOrder).not.toHaveBeenCalled()
  })
})
