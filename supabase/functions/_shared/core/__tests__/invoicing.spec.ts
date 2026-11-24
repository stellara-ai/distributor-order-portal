import { describe, expect, it } from 'vitest'

import { assertInvoiceable, hasSomethingToInvoice, NotInvoiceableError } from '../invoicing.ts'

const line = (unitPrice: number | null, quantity = 1000) => ({ unitPrice, quantity })

describe('what can be invoiced', () => {
  it('is an order with at least one price, though others wait for theirs', () => {
    expect(hasSomethingToInvoice({ lines: [line(null), line(250)], requests: [] })).toBe(true)
    expect(hasSomethingToInvoice({ lines: [line(null)], requests: [line(900)] })).toBe(true)
  })

  it('is never an order that would be all zeros', () => {
    expect(hasSomethingToInvoice({ lines: [line(null)], requests: [{ quantity: 2000 }] })).toBe(false)
    expect(hasSomethingToInvoice({ lines: [line(250, 0)], requests: [] })).toBe(false)
    expect(() => assertInvoiceable({ status: 'sent', lines: [line(null)], requests: [] })).toThrow(NotInvoiceableError)
  })

  it('waits while the kitchen has asked to cancel, and not once the office kept it', () => {
    const order = { status: 'sent' as const, lines: [line(250)], requests: [], cancelRequest: { at: 'x', by: 'Ana' } }
    expect(() => assertInvoiceable(order)).toThrow(NotInvoiceableError)
    expect(() => assertInvoiceable({ ...order, cancelRequest: { ...order.cancelRequest, keptAt: 'y' } })).not.toThrow()
  })
})
