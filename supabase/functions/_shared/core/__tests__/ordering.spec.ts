import { describe, expect, it } from 'vitest'

import { deliveryDateChoices, summarizeOrder, summarizeSentOrder } from '../ordering.ts'

describe('summarizeOrder', () => {
  it('counts products ordered and totals their line amounts', () => {
    const summary = summarizeOrder([
      { unitPrice: 3850, quantity: 3000 },
      { unitPrice: 2790, quantity: 35000 },
      { unitPrice: 419, quantity: 30000 },
    ])
    expect(summary).toEqual({ productCount: 3, total: 3850 * 3 + 2790 * 35 + 419 * 30, unpricedCount: 0 })
  })

  it('leaves out lines with no quantity', () => {
    const summary = summarizeOrder([
      { unitPrice: 3850, quantity: 0 },
      { unitPrice: 2790, quantity: 1000 },
    ])
    expect(summary).toEqual({ productCount: 1, total: 2790, unpricedCount: 0 })
  })

  it('counts a product without a price but never adds it to the total', () => {
    const summary = summarizeOrder([
      { unitPrice: null, quantity: 2000 },
      { unitPrice: 1875, quantity: 2000 },
    ])
    expect(summary).toEqual({ productCount: 2, total: 3750, unpricedCount: 1 })
  })

  it('rounds each line to the cent before adding', () => {
    // 3 x 0.333 of a unit at $1.01 is 0.33633 each line: 34 cents, three times.
    const third = { unitPrice: 101, quantity: 333 }
    expect(summarizeOrder([third, third, third]).total).toBe(102)
  })

  it('summarizes an empty order as nothing', () => {
    expect(summarizeOrder([])).toEqual({ productCount: 0, total: 0, unpricedCount: 0 })
  })
})

describe('deliveryDateChoices', () => {
  const everyDay = [0, 1, 2, 3, 4, 5, 6] as const

  it('starts on the day after today when every day is a delivery day', () => {
    // 2026-11-20 is a Friday.
    expect(deliveryDateChoices('2026-11-20', everyDay, 3)).toEqual(['2026-11-21', '2026-11-22', '2026-11-23'])
  })

  it('skips days that are not delivery days', () => {
    // Monday, Wednesday and Friday only.
    expect(deliveryDateChoices('2026-11-20', [1, 3, 5], 3)).toEqual(['2026-11-23', '2026-11-25', '2026-11-27'])
  })

  it('crosses a month and a year end', () => {
    expect(deliveryDateChoices('2026-12-31', everyDay, 2)).toEqual(['2027-01-01', '2027-01-02'])
  })

  it('offers nothing when the business has no delivery days', () => {
    expect(deliveryDateChoices('2026-11-20', [], 3)).toEqual([])
  })

  it('refuses a date that is not a calendar day', () => {
    for (const bad of ['2026-02-30', '20-11-2026', '']) {
      expect(() => deliveryDateChoices(bad, everyDay, 1)).toThrow(RangeError)
    }
  })
})

describe('a sent order’s summary, with the requests the office priced', () => {
  it('adds priced requests and leaves unpriced ones out, as before', () => {
    const summary = summarizeSentOrder({
      lines: [{ unitPrice: 419, quantity: 2_000 }],
      requests: [
        { unitPrice: 1_250, quantity: 2_000 },
        { quantity: 1_000 },
        { unitPrice: null, quantity: 3_000 },
      ],
    })
    expect(summary).toEqual({ productCount: 2, total: 838 + 2_500, unpricedCount: 0 })
  })

  it('leaves out lines the office removed', () => {
    expect(summarizeSentOrder({ lines: [{ unitPrice: 419, quantity: 0 }], requests: [] }).productCount).toBe(0)
  })
})
