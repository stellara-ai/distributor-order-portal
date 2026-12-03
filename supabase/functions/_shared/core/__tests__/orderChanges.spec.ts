import { describe, expect, it } from 'vitest'

import { canChangeOrder, canPriceLine, editLine, type EditableLine, LineEditError, orderHasChanges } from '../orderChanges.ts'
import { OrderStatusError } from '../orderStatus.ts'

const at = '2026-11-21T15:00:00Z'
const milk: EditableLine = { quantity: 24_000, unitPrice: 419 }
const espresso: EditableLine = { quantity: 2_000, unitPrice: null }

describe('which orders the office may change', () => {
  it('allows new and confirmed orders, not delivered ones', () => {
    expect(canChangeOrder({ status: 'sent' })).toBe(true)
    expect(canChangeOrder({ status: 'confirmed' })).toBe(true)
    expect(canChangeOrder({ status: 'delivered' })).toBe(false)
  })

  it('opens an invoiced order once its invoice is voided or being revised; never a delivered or canceled one', () => {
    const correcting = { invoiceId: 'i1', number: '56', method: 'void_and_replace', reason: 'Wrong price' }
    expect(canChangeOrder({ status: 'sent', correcting })).toBe(true)
    expect(canChangeOrder({ status: 'confirmed', correcting })).toBe(true)
    expect(canChangeOrder({ status: 'delivered', correcting })).toBe(false)
    expect(canChangeOrder({ status: 'canceled', correcting })).toBe(false)
  })

  it('refuses to edit a line of a delivered order', () => {
    expect(() => editLine({ status: 'delivered' }, milk, { quantity: 20_000 }, at)).toThrow(OrderStatusError)
  })

  it('waits for the office’s answer while the kitchen asks to cancel it', () => {
    const asked = { status: 'sent' as const, cancelRequest: { at, by: 'Ana Ruiz' } }
    expect(canChangeOrder(asked)).toBe(false)
    expect(canPriceLine(asked, espresso)).toBe(false)
    expect(() => editLine(asked, milk, { quantity: 20_000 }, at)).toThrow(OrderStatusError)
    expect(() => editLine(asked, espresso, { quantity: 2_000, unitPrice: 6_450 }, at)).toThrow(OrderStatusError)
    expect(canChangeOrder({ ...asked, cancelRequest: { at, by: 'Ana Ruiz', keptAt: at } })).toBe(true)
  })
})

describe('a delivered order', () => {
  const delivered = { status: 'delivered' as const }

  it('may still be given a price it lacks, and nothing else', () => {
    expect(canPriceLine(delivered, espresso)).toBe(true)
    expect(editLine(delivered, espresso, { quantity: 2_000, unitPrice: 6_450 }, at)).toEqual({ quantity: 2_000, unitPrice: 6_450 })
    expect(() => editLine(delivered, espresso, { quantity: 1_000, unitPrice: 6_450 }, at)).toThrow(OrderStatusError)
    expect(() => editLine(delivered, espresso, { quantity: 0, reason: 'other' }, at)).toThrow(OrderStatusError)
    expect(() => editLine(delivered, espresso, { quantity: 2_000 }, at)).toThrow(OrderStatusError)
    expect(() => editLine(delivered, espresso, { quantity: 2_000, unitPrice: 0 }, at)).toThrow(LineEditError)
  })

  it('keeps the price it was delivered at, and prices nothing that was not sent', () => {
    expect(canPriceLine(delivered, milk)).toBe(false)
    expect(() => editLine(delivered, milk, { quantity: 24_000, unitPrice: 399 }, at)).toThrow(OrderStatusError)
    expect(canPriceLine(delivered, { quantity: 0, unitPrice: null })).toBe(false)
  })

  it('keeps what the chef ordered beside a line the office had changed', () => {
    const cut = editLine({ status: 'sent' }, espresso, { quantity: 1_000 }, at)
    expect(editLine(delivered, cut, { quantity: 1_000, unitPrice: 6_450 }, 'later').change).toMatchObject({ originalQuantity: 2_000 })
  })
})

describe('a canceled order', () => {
  it('is never priced nor changed', () => {
    expect(canPriceLine({ status: 'canceled' }, espresso)).toBe(false)
    expect(() => editLine({ status: 'canceled' }, espresso, { quantity: 2_000, unitPrice: 100 }, at)).toThrow(OrderStatusError)
  })
})

describe('changing a quantity', () => {
  it('keeps what the chef ordered beside the new quantity', () => {
    expect(editLine({ status: 'sent' }, milk, { quantity: 20_000 }, at)).toEqual({
      quantity: 20_000,
      unitPrice: 419,
      change: { originalQuantity: 24_000, changedAt: at },
    })
  })

  it('keeps the first original through later changes', () => {
    const once = editLine({ status: 'sent' }, milk, { quantity: 20_000 }, at)
    expect(editLine({ status: 'confirmed' }, once, { quantity: 18_000 }, at).change?.originalQuantity).toBe(24_000)
  })

  it('drops the change when the quantity goes back to what was ordered', () => {
    const once = editLine({ status: 'sent' }, milk, { quantity: 20_000 }, at)
    expect(editLine({ status: 'sent' }, once, { quantity: 24_000 }, at)).toEqual({ quantity: 24_000, unitPrice: 419 })
  })

  it('refuses a quantity that is not whole thousandths of zero or more', () => {
    expect(() => editLine({ status: 'sent' }, milk, { quantity: -1_000 }, at)).toThrow(LineEditError)
    expect(() => editLine({ status: 'sent' }, milk, { quantity: 1.5 }, at)).toThrow(LineEditError)
  })
})

describe('removing a line', () => {
  it('sets the quantity to zero and keeps the reason', () => {
    expect(editLine({ status: 'sent' }, milk, { quantity: 0, reason: 'outOfStock' }, at)).toEqual({
      quantity: 0,
      unitPrice: 419,
      change: { originalQuantity: 24_000, reason: 'outOfStock', changedAt: at },
    })
  })

  it('needs a reason', () => {
    expect(() => editLine({ status: 'sent' }, milk, { quantity: 0 }, at)).toThrow(LineEditError)
  })

  it('keeps no reason once the line has a quantity again', () => {
    const removed = editLine({ status: 'sent' }, milk, { quantity: 0, reason: 'chefAsked' }, at)
    expect(editLine({ status: 'sent' }, removed, { quantity: 12_000, reason: 'chefAsked' }, at).change).toEqual({
      originalQuantity: 24_000,
      changedAt: at,
    })
  })
})

describe('pricing a line that had no price', () => {
  it('sets the unit price', () => {
    expect(editLine({ status: 'sent' }, espresso, { quantity: 2_000, unitPrice: 6_450 }, at)).toEqual({ quantity: 2_000, unitPrice: 6_450 })
  })

  it('refuses a price that is not whole cents above zero', () => {
    expect(() => editLine({ status: 'sent' }, espresso, { quantity: 2_000, unitPrice: 0 }, at)).toThrow(LineEditError)
    expect(() => editLine({ status: 'sent' }, espresso, { quantity: 2_000, unitPrice: 64.5 }, at)).toThrow(LineEditError)
  })

  it('does not change a price the business already set', () => {
    expect(() => editLine({ status: 'sent' }, milk, { quantity: 24_000, unitPrice: 399 }, at)).toThrow(LineEditError)
  })
})

describe('whether an order was changed', () => {
  it('is true once any line or request carries a change', () => {
    const changed = editLine({ status: 'sent' }, milk, { quantity: 20_000 }, at)
    expect(orderHasChanges({ lines: [milk], requests: [] })).toBe(false)
    expect(orderHasChanges({ lines: [changed], requests: [] })).toBe(true)
    expect(orderHasChanges({ lines: [], requests: [changed] })).toBe(true)
  })
})
