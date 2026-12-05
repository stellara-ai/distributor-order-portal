import { describe, expect, it } from 'vitest'

import { fitTools } from '@/shared/toolbarFit'
import type { OfficeOrder } from '../../../model'
import { orderToolPriority, orderTools, type OrderToolContext, type OrderToolKey } from '../orderTools'

function order(fields: Partial<OfficeOrder> = {}): OfficeOrder {
  return {
    reference: '1049',
    invoiced: false,
    locationId: 'loc-1',
    placedBy: { name: 'Ana Ruiz', email: '', phone: '+13055550142' },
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

/** The bar as a phone shows it, three slots between back and the bell: the icons, then what is under More. */
function bar(item: OfficeOrder, context: Partial<OrderToolContext> = {}) {
  const tools = orderTools(item, { ...office, ...context }).map((key) => ({ key, priority: orderToolPriority[key], final: key === 'void' || key === 'cancel' }))
  const fit = fitTools(tools, 3)
  const keys = (list: { key: OrderToolKey }[]) => list.map((tool) => tool.key)
  return { shown: keys(fit.shown), more: keys(fit.more) }
}

describe('the tools of an open order in its bottom toolbar', () => {
  it('a new order: Cancel order in the bar as itself, More being for two or more; its day is changed on its delivery line', () => {
    expect(bar(order())).toEqual({ shown: ['cancel'], more: [] })
  })

  it('a late new order: call, and Cancel order beside it', () => {
    expect(bar(order(), { today: '2026-11-23' })).toEqual({ shown: ['contact', 'cancel'], more: [] })
  })

  it('a late order with no phone or email to reach: no call', () => {
    expect(bar(order({ placedBy: { name: 'Ana Ruiz', email: '' } }), { today: '2026-11-23' }).shown).not.toContain('contact')
  })

  it('a new order the customer asked to cancel: nothing, as the answer is in the action bar', () => {
    expect(bar(order({ cancelRequest: { at: '2026-11-20T14:00:00Z', by: 'Ana Ruiz' } }))).toEqual({ shown: [], more: [] })
  })

  it('someone who may not change orders: no cancel', () => {
    expect(bar(order(), { mayEdit: false })).toEqual({ shown: [], more: [] })
  })

  it('an order in its time to undo, before its invoice is ready: nothing', () => {
    expect(bar(order({ status: 'confirmed', invoiced: true }), { invoiceReady: false })).toEqual({ shown: [], more: [] })
  })

  it('an invoiced order waiting to be signed: view and sign it; print, delivered without a signature, then Void, under More', () => {
    expect(bar(invoiced, { invoiceReady: true })).toEqual({ shown: ['invoice', 'sign'], more: ['print', 'unsigned', 'void'] })
  })

  it('an invoiced order someone may not void: still the same, as print and delivered without a signature do not fit', () => {
    expect(bar(invoiced, { invoiceReady: true, mayVoid: false })).toEqual({ shown: ['invoice', 'sign'], more: ['print', 'unsigned'] })
  })

  it('an invoice the customer signed before delivery: no Sign; marking it delivered, then Void', () => {
    const signed = { ...invoiced, confirmedAt: '2026-11-20T14:00:00Z', signed: [{ outcome: 'signed_early' as const, signerName: 'Ana Ruiz', signedAt: '2026-11-20T15:00:00Z', byClient: true, problems: [] }] }
    expect(orderTools(signed, { ...office, invoiceReady: true })).toEqual(['invoice', 'print', 'unsigned', 'void'])
  })

  it('a signature on an invoice voided since: it is signed again', () => {
    const resigned = { ...invoiced, confirmedAt: '2026-11-20T16:00:00Z', signed: [{ outcome: 'signed_early' as const, signerName: 'Ana Ruiz', signedAt: '2026-11-20T15:00:00Z', byClient: true, problems: [] }] }
    expect(orderTools(resigned, { ...office, invoiceReady: true })).toContain('sign')
  })

  it('an invoiced order not to be signed here: view and print it, and Void beside them', () => {
    expect(bar({ ...invoiced, signable: false }, { invoiceReady: true })).toEqual({ shown: ['invoice', 'print', 'void'], more: [] })
  })

  it('an invoice being corrected: no Void while it is', () => {
    expect(bar({ ...invoiced, correcting: { invoiceId: 'i1', number: '2045', method: 'void_and_replace', reason: 'Wrong price' } }, { invoiceReady: true })).not.toMatchObject({ shown: expect.arrayContaining(['void']) })
    expect(bar({ ...invoiced, correcting: { invoiceId: 'i1', number: '2045', method: 'void_and_replace', reason: 'Wrong price' } }, { invoiceReady: true }).more).not.toContain('void')
  })

  it('a delivered order: view and print its invoice, nothing more, as a delivered order is final', () => {
    expect(bar(order({ status: 'delivered', invoiced: true, invoiceNumber: '2045' }), { invoiceReady: true })).toEqual({ shown: ['invoice', 'print'], more: [] })
  })

  it('a canceled order: nothing', () => {
    expect(bar(order({ status: 'canceled' }))).toEqual({ shown: [], more: [] })
  })
})
