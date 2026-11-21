import { describe, expect, it } from 'vitest'

import { canChangeOrder, editLine, type EditableLine, LineEditError, orderHasChanges } from '../orderChanges.ts'
import { OrderStatusError } from '../orderStatus.ts'

const at = '2026-11-21T15:00:00Z'
const milk: EditableLine = { quantity: 24_000, unitPrice: 419 }
const espresso: EditableLine = { quantity: 2_000, unitPrice: null }

describe('which orders the office may change', () => {
  it('allows new and confirmed orders, not delivered ones', () => {
    expect(canChangeOrder('sent')).toBe(true)
    expect(canChangeOrder('confirmed')).toBe(true)
    expect(canChangeOrder('delivered')).toBe(false)
  })

  it('refuses to edit a line of a delivered order', () => {
    expect(() => editLine('delivered', milk, { quantity: 20_000 }, at)).toThrow(OrderStatusError)
  })
})

describe('changing a quantity', () => {
  it('keeps what the chef ordered beside the new quantity', () => {
    expect(editLine('sent', milk, { quantity: 20_000 }, at)).toEqual({
      quantity: 20_000,
      unitPrice: 419,
      change: { originalQuantity: 24_000, changedAt: at },
    })
  })

  it('keeps the first original through later changes', () => {
    const once = editLine('sent', milk, { quantity: 20_000 }, at)
    expect(editLine('confirmed', once, { quantity: 18_000 }, at).change?.originalQuantity).toBe(24_000)
  })

  it('drops the change when the quantity goes back to what was ordered', () => {
    const once = editLine('sent', milk, { quantity: 20_000 }, at)
    expect(editLine('sent', once, { quantity: 24_000 }, at)).toEqual({ quantity: 24_000, unitPrice: 419 })
  })

  it('refuses a quantity that is not whole thousandths of zero or more', () => {
    expect(() => editLine('sent', milk, { quantity: -1_000 }, at)).toThrow(LineEditError)
    expect(() => editLine('sent', milk, { quantity: 1.5 }, at)).toThrow(LineEditError)
  })
})

describe('removing a line', () => {
  it('sets the quantity to zero and keeps the reason', () => {
    expect(editLine('sent', milk, { quantity: 0, reason: 'outOfStock' }, at)).toEqual({
      quantity: 0,
      unitPrice: 419,
      change: { originalQuantity: 24_000, reason: 'outOfStock', changedAt: at },
    })
  })

  it('needs a reason', () => {
    expect(() => editLine('sent', milk, { quantity: 0 }, at)).toThrow(LineEditError)
  })

  it('keeps no reason once the line has a quantity again', () => {
    const removed = editLine('sent', milk, { quantity: 0, reason: 'chefAsked' }, at)
    expect(editLine('sent', removed, { quantity: 12_000, reason: 'chefAsked' }, at).change).toEqual({
      originalQuantity: 24_000,
      changedAt: at,
    })
  })
})

describe('pricing a line that had no price', () => {
  it('sets the unit price', () => {
    expect(editLine('sent', espresso, { quantity: 2_000, unitPrice: 6_450 }, at)).toEqual({ quantity: 2_000, unitPrice: 6_450 })
  })

  it('refuses a price that is not whole cents above zero', () => {
    expect(() => editLine('sent', espresso, { quantity: 2_000, unitPrice: 0 }, at)).toThrow(LineEditError)
    expect(() => editLine('sent', espresso, { quantity: 2_000, unitPrice: 64.5 }, at)).toThrow(LineEditError)
  })

  it('does not change a price the business already set', () => {
    expect(() => editLine('sent', milk, { quantity: 24_000, unitPrice: 399 }, at)).toThrow(LineEditError)
  })
})

describe('whether an order was changed', () => {
  it('is true once any line or request carries a change', () => {
    const changed = editLine('sent', milk, { quantity: 20_000 }, at)
    expect(orderHasChanges({ lines: [milk], requests: [] })).toBe(false)
    expect(orderHasChanges({ lines: [changed], requests: [] })).toBe(true)
    expect(orderHasChanges({ lines: [], requests: [changed] })).toBe(true)
  })
})
