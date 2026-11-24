import { describe, expect, it } from 'vitest'

import type { CancelRequest } from '../cancelRequest.ts'
import { addOfficeLine } from '../officeLines.ts'
import { type EditableLine, editLine, LineEditError, orderHasChanges } from '../orderChanges.ts'
import { type OrderStatus, OrderStatusError } from '../orderStatus.ts'

type Line = EditableLine & { productId: string; unitPrice: number | null }
type Request = EditableLine & { id: string; text: string }
interface Order {
  status: OrderStatus
  lines: Line[]
  requests: Request[]
  cancelRequest?: CancelRequest
}

const at = '2026-11-24T14:00:00Z'
const milk: Line = { productId: 'milk', unitPrice: 419, quantity: 24000 }
const oat: Line = { productId: 'oat', unitPrice: 599, quantity: 0 }
const flowers: Request = { id: 'r1', text: 'Edible flowers', quantity: 1000 }
const order = (fields: Partial<Order> = {}): Order => ({ status: 'sent', lines: [milk], requests: [flowers], ...fields })
const add = (to: Order, line: Parameters<typeof addOfficeLine<Line, Request, Order>>[1]) => addOfficeLine<Line, Request, Order>(to, line, at)

describe('a product the office adds', () => {
  it('joins the order at the price given, marked as the office’s', () => {
    const after = add(order(), { line: oat, quantity: 6000 })
    expect(after.lines).toEqual([milk, { ...oat, quantity: 6000, added: { at } }])
    expect(orderHasChanges(after)).toBe(true)
  })

  it('may be written in, with a price or without', () => {
    const after = add(order(), { request: { id: 'r2', text: '  Oat cream ', quantity: 0, unitPrice: 700 }, quantity: 2000 })
    expect(after.requests[1]).toEqual({ id: 'r2', text: 'Oat cream', unitPrice: 700, quantity: 2000, added: { at } })
    expect(add(order(), { request: { id: 'r3', text: 'Cream', quantity: 0 }, quantity: 1000 }).requests[1]?.unitPrice).toBeUndefined()
  })

  it('stands in for another, which is kept as a substitution', () => {
    const after = add(order(), { line: oat, quantity: 24000, substitutes: { kind: 'product', productId: 'milk' } })
    expect(after.lines).toEqual([
      { ...milk, quantity: 0, change: { originalQuantity: 24000, reason: 'substitution', changedAt: at } },
      { ...oat, quantity: 24000, added: { at, substitutes: 'milk' } },
    ])
  })

  it('may stand in for a request', () => {
    const after = add(order(), { line: oat, quantity: 1000, substitutes: { kind: 'request', requestId: 'r1' } })
    expect(after.requests[0]).toMatchObject({ quantity: 0, change: { originalQuantity: 1000, reason: 'substitution' } })
    expect(after.lines[1]?.added).toEqual({ at, substitutes: 'r1' })
  })

  it('waits for the office’s answer while the kitchen asks to cancel the order', () => {
    expect(() => add({ ...order(), cancelRequest: { at, by: 'Ana Ruiz' } }, { line: oat, quantity: 1000 })).toThrow(OrderStatusError)
  })

  it('is refused when it makes no sense', () => {
    const refused = (line: Parameters<typeof add>[1], to = order()) => expect(() => add(to, line)).toThrow(LineEditError)
    refused({ line: milk, quantity: 1000 })
    refused({ line: oat, quantity: 0 })
    refused({ line: oat, quantity: 1.5 })
    refused({ quantity: 1000 })
    refused({ line: oat, request: flowers, quantity: 1000 })
    refused({ request: { id: 'r2', text: '  ', quantity: 0 }, quantity: 1000 })
    refused({ request: { id: 'r2', text: 'Cream', quantity: 0, unitPrice: 0 }, quantity: 1000 })
    refused({ line: oat, quantity: 1000, substitutes: { kind: 'product', productId: 'eggs' } })
    refused({ line: oat, quantity: 1000, substitutes: { kind: 'product', productId: 'milk' } }, order({ lines: [{ ...milk, quantity: 0 }] }))
    refused({ line: { ...oat, productId: 'soy' }, quantity: 1000, substitutes: { kind: 'product', productId: 'oat' } }, order({ lines: [milk, { ...oat, quantity: 1000, added: { at } }] }))
  })

  it('is refused once the order is delivered or canceled', () => {
    for (const status of ['delivered', 'canceled'] as const) {
      expect(() => add(order({ status }), { line: oat, quantity: 1000 })).toThrow(OrderStatusError)
    }
  })

  it('changes without an original to keep, down to zero without a reason', () => {
    const line: Line = { ...oat, quantity: 6000, added: { at } }
    expect(editLine({ status: 'sent' }, line, { quantity: 8000 }, at)).toEqual({ ...line, quantity: 8000 })
    expect(editLine({ status: 'sent' }, line, { quantity: 0 }, at)).toEqual({ ...line, quantity: 0 })
    expect(editLine({ status: 'sent' }, { ...line, unitPrice: null }, { quantity: 6000, unitPrice: 500 }, at)).toEqual({ ...line, unitPrice: 500 })
  })
})
