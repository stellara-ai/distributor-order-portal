import { describe, expect, it } from 'vitest'

import { isOverdue } from '../invoicing.ts'

const at = Date.parse('2026-11-26T15:00:00Z')
const order = { status: 'confirmed' as const, confirmedAt: '2026-11-26T15:00:00Z', lines: [{ quantity: 1000, unitPrice: 100 as number | null }], requests: [] }

describe('an invoice that should exist by now', () => {
  it('is late after five minutes, not before', () => {
    expect(isOverdue(order, at + 5 * 60_000)).toBe(false)
    expect(isOverdue(order, at + 5 * 60_000 + 1)).toBe(true)
  })

  it('is not late while it waits for a price, nor on an order not confirmed', () => {
    expect(isOverdue({ ...order, lines: [{ quantity: 1000, unitPrice: null }] }, at + 600_000)).toBe(false)
    expect(isOverdue({ ...order, status: 'sent' }, at + 600_000)).toBe(false)
  })
})
