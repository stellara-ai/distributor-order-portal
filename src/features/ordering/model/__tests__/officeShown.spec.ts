import { describe, expect, it } from 'vitest'

import type { PastOrder } from '../index'
import { asShown } from '../officeShown'

const name = { en: 'Milk', es: 'Leche' }
const unit = { en: 'Gallon', es: 'Galón' }
const line = (productId: string, quantity: number) => ({ productId, name, unit, unitPrice: 400, quantity })
const changed = { ...line('milk', 12000), change: { originalQuantity: 24000, changedAt: 'x' } }
const removed = { ...line('eggs', 0), change: { originalQuantity: 2000, reason: 'outOfStock' as const, changedAt: 'x' } }
const added = { ...line('bread', 3000), added: { at: 'x' } }

const order: PastOrder = {
  reference: '1050',
  locationId: 'kitchen',
  placedBy: { name: 'Ana Ruiz', email: 'ana.ruiz@example.com' },
  sentAt: '2026-11-23T14:00:00Z',
  deliveryDate: '2026-11-25',
  status: 'sent',
  revision: 1,
  note: '',
  lines: [changed, removed, added],
  requests: [],
  moved: { from: '2026-11-24', at: 'x' },
  cancelRequest: { at: 'x', by: 'Ana Ruiz', keptAt: 'y' },
}

describe("an order as its location's people are shown it", () => {
  it('is untouched where every switch is on, or none are known', () => {
    expect(asShown(order, { products: true, day: true, kept: true })).toEqual(order)
    expect(asShown(order, undefined)).toBe(order)
  })

  it("keeps the office's product changes to itself: no marks, and the lines it took out are gone", () => {
    const shown = asShown(order, { products: false, day: true, kept: true })
    expect(shown.lines).toEqual([line('milk', 12000), line('bread', 3000)])
    expect(shown.moved).toEqual(order.moved)
  })

  it("keeps its day change and its answer to a cancel request to itself", () => {
    const shown = asShown(order, { products: true, day: false, kept: false })
    expect(shown.moved).toBeUndefined()
    expect(shown.cancelRequest).toBeUndefined()
    expect(asShown({ ...order, cancelRequest: { at: 'x', by: 'Ana Ruiz' } }, { products: true, day: true, kept: false }).cancelRequest).toEqual({ at: 'x', by: 'Ana Ruiz' })
  })
})
