import { describe, expect, it } from 'vitest'

import { hubOrder } from '@/shared/barHub'
import type { OfficeOrder } from '../../../model'
import { orderToolPriority, orderTools, type OrderToolContext, type OrderToolKey } from '../orderTools'

function order(fields: Partial<OfficeOrder> = {}): OfficeOrder {
  return {
    reference: '1049',
    invoiced: false,
    locationId: 'loc-1',
    // Nobody to reach unless a test says so: Call and Email are tested on their own.
    placedBy: { name: 'Ana Ruiz', email: '' },
    location: { id: 'loc-1', name: 'Main kitchen', clientName: 'Client' },
    sentAt: '2026-11-20T13:00:00Z',
    deliveryDate: '2026-11-21',
    status: 'sent',
    revision: 1,
    note: '',
    requests: [],
    lines: [],
    ...fields,
  }
}

const office: OrderToolContext = { today: '2026-11-20', invoiceReady: false, mayVoid: true, mayEdit: true }
const invoiced = order({ status: 'confirmed', invoiced: true, invoiceNumber: '2045', signable: true })

/** The Actions sheet as a phone shows it: View invoice is the bar's lead, so not in it; what cannot be undone last, apart. */
function bar(item: OfficeOrder, context: Partial<OrderToolContext> = {}) {
  const tools = orderTools(item, { ...office, ...context })
    .filter((key) => key !== 'invoice')
    .map((key) => ({ key, priority: orderToolPriority[key], final: key === 'void' || key === 'cancel' }))
  const sheet = hubOrder(tools)
  const keys = (list: { key: OrderToolKey }[]) => list.map((tool) => tool.key)
  return { open: keys(sheet.open), final: keys(sheet.final) }
}

describe('the tools of an open order in its bottom toolbar', () => {
  it('a new order: Cancel order, apart; its day is changed on its delivery line', () => {
    expect(bar(order())).toEqual({ open: [], final: ['cancel'] })
  })

  it('calls or emails whoever sent it on any order, late or not, with what there is to reach them', () => {
    expect(bar(order({ placedBy: { name: 'Ana Ruiz', email: 'ana@example.com', phone: '+13055550142' } }))).toEqual({ open: ['call', 'email'], final: ['cancel'] })
    expect(bar(order({ status: 'delivered', invoiced: true, placedBy: { name: 'Ana Ruiz', email: '', phone: '+13055550142' } }), { invoiceReady: true }).open).toEqual(['print', 'call'])
  })

  it('no phone or email to reach: neither', () => {
    expect(bar(order({ placedBy: { name: 'Ana Ruiz', email: '' } })).open).toEqual([])
  })

  it('a new order the customer asked to cancel: nothing, as the answer is in the action bar', () => {
    expect(bar(order({ cancelRequest: { at: '2026-11-20T14:00:00Z', by: 'Ana Ruiz' } }))).toEqual({ open: [], final: [] })
  })

  it('someone who may not change orders: no cancel', () => {
    expect(bar(order(), { mayEdit: false })).toEqual({ open: [], final: [] })
  })

  it('an order in its time to undo, before its invoice is ready: nothing', () => {
    expect(bar(order({ status: 'confirmed', invoiced: true }), { invoiceReady: false })).toEqual({ open: [], final: [] })
  })

  it('an invoiced order waiting to be signed: print, sign, delivered without a signature, then Void apart', () => {
    expect(bar(invoiced, { invoiceReady: true })).toEqual({ open: ['print', 'sign', 'unsigned'], final: ['void'] })
  })

  it('an invoiced order someone may not void: the same, without Void', () => {
    expect(bar(invoiced, { invoiceReady: true, mayVoid: false })).toEqual({ open: ['print', 'sign', 'unsigned'], final: [] })
  })

  it('an invoice the customer signed before delivery: no Sign; marking it delivered, then Void', () => {
    const signed = { ...invoiced, confirmedAt: '2026-11-20T14:00:00Z', signed: [{ outcome: 'signed_early' as const, signerName: 'Ana Ruiz', signedAt: '2026-11-20T15:00:00Z', byClient: true, problems: [] }] }
    expect(orderTools(signed, { ...office, invoiceReady: true })).toEqual(['invoice', 'print', 'unsigned', 'void'])
  })

  it('a signature on an invoice voided since: it is signed again', () => {
    const resigned = { ...invoiced, confirmedAt: '2026-11-20T16:00:00Z', signed: [{ outcome: 'signed_early' as const, signerName: 'Ana Ruiz', signedAt: '2026-11-20T15:00:00Z', byClient: true, problems: [] }] }
    expect(orderTools(resigned, { ...office, invoiceReady: true })).toContain('sign')
  })

  it('an invoiced order not to be signed here: print it, and Void apart', () => {
    expect(bar({ ...invoiced, signable: false }, { invoiceReady: true })).toEqual({ open: ['print'], final: ['void'] })
  })

  it('an invoice being corrected: no Void while it is', () => {
    expect(bar({ ...invoiced, correcting: { invoiceId: 'i1', number: '2045', method: 'void_and_replace', reason: 'Wrong price' } }, { invoiceReady: true }).final).not.toContain('void')
  })

  it('a delivered order: print its invoice, nothing more, as a delivered order is final', () => {
    expect(bar(order({ status: 'delivered', invoiced: true, invoiceNumber: '2045' }), { invoiceReady: true })).toEqual({ open: ['print'], final: [] })
  })

  it('a canceled order: nothing', () => {
    expect(bar(order({ status: 'canceled' }))).toEqual({ open: [], final: [] })
  })

  it('Record payment, before Void, while its invoice owes and the person keeps payments', () => {
    const owing = { ...invoiced, payment: { invoiceId: 'i', clientId: 'c', status: 'unpaid' as const, totalCents: 1000, paidCents: 0, owedCents: 1000, dueOn: '2026-12-21', daysOverdue: 0 } }
    expect(orderTools(owing, { ...office, invoiceReady: true, mayPay: true })).toContain('pay')
    expect(bar(owing, { invoiceReady: true, mayPay: true }).open.at(-1)).toBe('pay')
    expect(orderTools(owing, { ...office, invoiceReady: true, mayPay: false })).not.toContain('pay')
    const paid = { ...owing, payment: { ...owing.payment, status: 'paid' as const, paidCents: 1000, owedCents: 0 } }
    expect(orderTools(paid, { ...office, invoiceReady: true, mayPay: true })).not.toContain('pay')
  })

  it('Credit memo once delivered, paid or not, after Record payment, for whoever keeps payments', () => {
    const payment = { invoiceId: 'i', clientId: 'c', status: 'paid' as const, totalCents: 1000, paidCents: 1000, owedCents: 0, dueOn: '2026-12-21', daysOverdue: 0 }
    const delivered = order({ status: 'delivered', invoiced: true, invoiceNumber: '2045', payment })
    expect(bar(delivered, { invoiceReady: true, mayPay: true }).open).toEqual(['print', 'credit'])
    expect(orderTools(delivered, { ...office, invoiceReady: true, mayPay: false })).not.toContain('credit')
    // Before delivery the invoice is corrected instead.
    expect(orderTools({ ...invoiced, payment }, { ...office, invoiceReady: true, mayPay: true })).not.toContain('credit')
  })
})
