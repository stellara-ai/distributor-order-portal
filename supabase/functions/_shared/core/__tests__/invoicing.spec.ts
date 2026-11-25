import { describe, expect, it } from 'vitest'

import { assertInvoiceable, canBeIssued, hasSomethingToInvoice, invoiceReady, NotInvoiceableError, waitsForPrice } from '../invoicing.ts'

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

describe('when the invoice exists', () => {
  const confirmedAt = '2026-11-25T14:00:00.000Z'
  const order = { status: 'confirmed' as const, confirmedAt, lines: [line(250)], requests: [] }

  it('is once the time to undo has passed, and not before', () => {
    expect(invoiceReady(order, '2026-11-25T14:02:00.000Z')).toBe(false)
    expect(invoiceReady(order, '2026-11-25T14:02:00.001Z')).toBe(true)
  })

  it('is at once for a delivered order, and never for a new or canceled one', () => {
    expect(invoiceReady({ ...order, status: 'delivered' }, confirmedAt)).toBe(true)
    expect(canBeIssued({ ...order, status: 'sent' })).toBe(false)
    expect(canBeIssued({ ...order, status: 'canceled' })).toBe(false)
  })

  it('waits for the price of everything sent, requests included, and of nothing else', () => {
    expect(waitsForPrice({ lines: [line(250), line(null)], requests: [] })).toBe(true)
    expect(canBeIssued({ ...order, requests: [{ quantity: 1000 }] })).toBe(false)
    expect(canBeIssued({ ...order, lines: [line(250), line(null, 0)] })).toBe(true)
    expect(canBeIssued({ ...order, lines: [line(250), line(0)] })).toBe(true)
  })
})
