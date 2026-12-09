import { describe, expect, it } from 'vitest'

import { eventOfStep } from '@core/events'
import type { PastOrder } from '@core/order'

import { historyFrom, type HistoryRecord, historyRows, type OrderSnapshot } from '../orderHistory'
import { deliveryProblems, eventOfAction, orderTimeline, shownSteps, snapshotDetails, tuckedEvents } from '../orderTimeline'

const line = { productId: 'milk', name: { en: 'Milk', es: 'Leche' }, unit: { en: 'Case', es: 'Caja' }, unitPrice: 100, quantity: 1000 }
const order: PastOrder = {
  reference: '1001',
  locationId: 'kitchen',
  placedBy: { name: 'Ana', email: 'ana@example.com' },
  sentAt: '2026-11-25T14:00:00Z',
  deliveryDate: '2026-11-26',
  status: 'sent',
  revision: 1,
  lines: [line],
  requests: [],
  note: '',
}

const said = (past: PastOrder) => orderTimeline(past).map(({ action, by }) => `${action}${by ? ` ${by}` : ''}`)

describe("an order's history", () => {
  it('starts with who ordered it', () => {
    expect(orderTimeline(order)).toEqual([{ at: '2026-11-25T14:00:00Z', by: 'Ana', action: 'ordered' }])
  })

  it('lists everything in the order it happened, the office without a name', () => {
    const past: PastOrder = {
      ...order,
      status: 'delivered',
      chefChange: { at: '2026-11-25T15:00:00Z', by: 'Luis', before: { deliveryDate: '2026-11-26', note: '', lines: [], requests: [] } },
      lines: [{ ...line, change: { originalQuantity: 2000, changedAt: '2026-11-25T16:00:00Z' } }, { ...line, productId: 'eggs', added: { at: '2026-11-25T16:30:00Z' } }],
      moved: { from: '2026-11-25', at: '2026-11-25T15:30:00Z' },
      confirmedAt: '2026-11-25T17:00:00Z',
      deliveredAt: '2026-11-26T09:00:00Z',
      signed: [
        { outcome: 'exceptions', signerName: 'Rosa', signedAt: '2026-11-26T09:00:00Z', byClient: true, problems: [] },
        { outcome: 'signed_early', signerName: 'Ana', signedAt: '2026-11-25T18:00:00Z', byClient: true, problems: [] },
      ],
    }
    expect(said(past)).toEqual(['ordered Ana', 'changed Luis', 'dayChanged', 'productsChanged', 'productsChanged', 'invoiced', 'signedEarly Ana', 'signedWithProblems Rosa'])
    expect(orderTimeline(past).find(({ action }) => action === 'dayChanged')?.details).toEqual([{ kind: 'day', from: '2026-11-25', to: '2026-11-26' }])
  })

  it('says a cancel asked for and declined', () => {
    expect(said({ ...order, cancelRequest: { at: '2026-11-25T15:00:00Z', by: 'Ana', keptAt: '2026-11-25T15:10:00Z' } })).toEqual(['ordered Ana', 'cancelAsked Ana', 'cancelDeclined'])
  })

  it('says delivered on paper, or delivered with no record, once', () => {
    const paper: PastOrder = { ...order, status: 'delivered', confirmedAt: '2026-11-25T17:00:00Z', deliveredAt: '2026-11-25T19:00:00Z', signed: [{ outcome: 'signed_on_paper', signedAt: '2026-11-25T19:00:00Z', byClient: false, problems: [] }] }
    expect(said(paper)).toEqual(['ordered Ana', 'invoiced', 'deliveredOnPaper'])
    expect(said({ ...paper, signed: undefined })).toEqual(['ordered Ana', 'invoiced', 'delivered'])
  })
})

describe('what went wrong at the door', () => {
  const arrived = (outcome: 'all_received' | 'exceptions' | 'not_checked', problems: ('short' | 'damaged' | 'refused')[] = []): PastOrder => ({
    ...order,
    status: 'delivered',
    signed: [{ outcome, signerName: 'Rosa', signedAt: '2026-11-26T09:00:00Z', byClient: true, problems: problems.map((problem) => ({ description: 'Milk', problem, delivered: 0, invoiced: 1000, reason: '' })) }],
  })

  it('is nothing when all arrived, or before it did', () => {
    expect(deliveryProblems(arrived('all_received'))).toEqual([])
    expect(deliveryProblems(order)).toEqual([])
  })

  it('names each kind of problem once, in a fixed order', () => {
    expect(deliveryProblems(arrived('exceptions', ['refused', 'short', 'short']))).toEqual(['short', 'refused'])
  })

  it('says when it was signed without checking', () => {
    expect(deliveryProblems(arrived('not_checked'))).toEqual(['notChecked'])
  })
})

describe('what each change did', () => {
  const egg = { ...line, productId: 'eggs', name: { en: 'Eggs', es: 'Huevos' } }
  const bread = { ...line, productId: 'bread', name: { en: 'Bread', es: 'Pan' } }

  it("lists the chef's change against the order as first sent", () => {
    const past: PastOrder = {
      ...order,
      deliveryDate: '2026-11-27',
      note: 'Back door',
      lines: [{ ...line, quantity: 3000 }, egg],
      requests: [{ id: 'basil', text: 'Basil', quantity: 1000 }],
      chefChange: { at: '2026-11-25T15:00:00Z', by: 'Luis', before: { deliveryDate: '2026-11-26', note: '', lines: [line, bread], requests: [] } },
    }
    expect(orderTimeline(past).find(({ action }) => action === 'changed')?.details).toEqual(
      expect.arrayContaining([
        { kind: 'quantity', item: line.name, from: 1000, to: 3000 },
        { kind: 'added', item: egg.name, quantity: 1000 },
        { kind: 'removed', item: bread.name },
        { kind: 'added', item: 'Basil', quantity: 1000 },
        { kind: 'day', from: '2026-11-26', to: '2026-11-27' },
        { kind: 'note' },
      ]),
    )
  })

  it("groups the office's changes made close together, and names what a line was sent instead of", () => {
    const past: PastOrder = {
      ...order,
      lines: [
        { ...line, quantity: 0, change: { originalQuantity: 2000, reason: 'substitution', changedAt: '2026-11-25T16:00:00Z' } },
        { ...egg, added: { at: '2026-11-25T16:01:00Z', substitutes: 'milk' } },
        { ...bread, quantity: 4000, change: { originalQuantity: 2000, changedAt: '2026-11-25T18:00:00Z' } },
      ],
    }
    const office = orderTimeline(past).filter(({ action }) => action === 'productsChanged')
    expect(office.map(({ at, details }) => [at, details])).toEqual([
      ['2026-11-25T16:01:00Z', [{ kind: 'removed', item: line.name, reason: 'substitution' }, { kind: 'added', item: egg.name, quantity: 1000, instead: line.name }]],
      ['2026-11-25T18:00:00Z', [{ kind: 'quantity', item: bread.name, from: 2000, to: 4000 }]],
    ])
  })
})

describe('the history from its records', () => {
  const item = (id: string, product: string | null, name: string, quantity: number, more: Partial<OrderSnapshot['items'][number]> = {}) => ({
    id, product_id: product, name_en: name, name_es: name, quantity, unit_price_cents: 100, removal_reason: null, substitutes: null, ...more,
  })
  const step = (items: OrderSnapshot['items'], more: Partial<OrderSnapshot> = {}): OrderSnapshot => ({ status: 'sent', delivery_date: '2026-11-27', delivery_time: null, note: '', items, ...more })
  const sent = step([item('a', 'milk', 'Milk', 2000), item('b', 'bread', 'Bread', 1000)])

  it('says what one step did', () => {
    const after = step([item('c', 'milk', 'Milk', 3000), item('d', 'bread', 'Bread', 0, { removal_reason: 'out_of_stock' }), item('e', 'eggs', 'Eggs', 1000, { substitutes: 'd' }), item('f', null, 'Basil', 1000)], { delivery_date: '2026-11-28', note: 'Back door' })
    expect(snapshotDetails(sent, after)).toEqual([
      { kind: 'quantity', item: { en: 'Milk', es: 'Milk' }, from: 2000, to: 3000 },
      { kind: 'removed', item: { en: 'Bread', es: 'Bread' }, reason: 'out_of_stock' },
      { kind: 'added', item: { en: 'Eggs', es: 'Eggs' }, quantity: 1000, instead: { en: 'Bread', es: 'Bread' } },
      { kind: 'added', item: 'Basil', quantity: 1000 },
      { kind: 'day', from: '2026-11-27', to: '2026-11-28' },
      { kind: 'note' },
    ])
    expect(snapshotDetails(sent, step([item('a', 'milk', 'Milk', 2000, { unit_price_cents: 250 }), item('b', 'bread', 'Bread', 1000)]))).toEqual([
      { kind: 'price', item: { en: 'Milk', es: 'Milk' }, from: 100, to: 250 },
    ])
  })

  it('lists every step with who did it, the office in one sitting as one entry', () => {
    const records: HistoryRecord[] = [
      { at: '2026-11-25T14:00:00Z', action: 'submit_order', byName: 'Ana', byOffice: false, after: sent },
      { at: '2026-11-25T15:00:00Z', action: 'change_order', byName: 'Ana', byOffice: false, after: step([item('a', 'milk', 'Milk', 4000), item('b', 'bread', 'Bread', 1000)]) },
      { at: '2026-11-25T16:00:00Z', action: 'edit_line', byName: 'Mari', byOffice: true, after: step([item('a', 'milk', 'Milk', 3000), item('b', 'bread', 'Bread', 1000)]) },
      { at: '2026-11-25T16:02:00Z', action: 'add_line', byName: 'Mari', byOffice: true, after: step([item('a', 'milk', 'Milk', 3000), item('b', 'bread', 'Bread', 1000), item('g', 'eggs', 'Eggs', 1000)]) },
      { at: '2026-11-25T17:00:00Z', action: 'confirm_order', byName: 'Mari', byOffice: true },
      { at: '2026-11-25T17:01:00Z', action: 'issue_invoice', byOffice: true },
    ]
    expect(orderTimeline(order, records).map(({ action, by, details }) => [action, by, details?.length ?? 0])).toEqual([
      ['ordered', 'Ana', 0],
      ['changed', 'Ana', 1],
      ['productsChanged', 'Mari', 2],
      ['invoiced', 'Mari', 0],
    ])
  })

  it('tells a step against the order just before it, so a step not shown does not appear in the next', () => {
    const edited = step([item('a', 'milk', 'Milk', 3000), item('b', 'bread', 'Bread', 1000)])
    // The office's edit is not shown to this customer: the confirmation that follows changed nothing of its own.
    const records: HistoryRecord[] = [
      { at: '2026-11-25T14:00:00Z', action: 'submit_order', byName: 'Ana', byOffice: false, after: sent },
      { at: '2026-11-25T17:00:00Z', action: 'confirm_order', byOffice: true, after: edited, before: edited },
    ]
    expect(orderTimeline(order, records).map(({ action, details }) => [action, details?.length ?? 0])).toEqual([
      ['ordered', 0],
      ['invoiced', 0],
    ])
  })

  it('shows only the milestones where the records cannot be read', () => {
    const past: PastOrder = { ...order, chefChange: { at: '2026-11-25T15:00:00Z', by: 'Luis', before: { deliveryDate: '2026-11-26', note: '', lines: [], requests: [] } }, confirmedAt: '2026-11-25T17:00:00Z' }
    expect(said({ ...past }).includes('changed Luis')).toBe(true)
    expect(orderTimeline(past, []).map(({ action }) => action)).toEqual(['ordered', 'invoiced'])
  })

  it('adds to an older order its cancellation and an invoice taken back, from its records', () => {
    const old: HistoryRecord[] = [
      { at: '2026-11-25T14:00:00Z', action: 'submit_order', byName: 'Ana', byOffice: false },
      { at: '2026-11-25T15:00:00Z', action: 'undo_confirm', byName: 'Mari', byOffice: true },
      { at: '2026-11-25T16:00:00Z', action: 'cancel_order', byName: 'Mari', byOffice: true },
    ]
    const asked: PastOrder = { ...order, status: 'canceled', cancelRequest: { at: '2026-11-25T15:30:00Z', by: 'Ana' } }
    expect(said(asked)).toEqual(['ordered Ana', 'cancelAsked Ana'])
    expect(orderTimeline(asked, old).map(({ action, by }) => `${action} ${by}`)).toEqual(['ordered Ana', 'invoiceUndone Mari', 'cancelAsked Ana', 'canceled Mari'])
  })

  it('tells an older order from the order itself', () => {
    const old: HistoryRecord[] = [{ at: '2026-11-24T14:00:00Z', action: 'submit_order', byName: 'Ana', byOffice: false }]
    expect(orderTimeline(order, old)).toEqual(orderTimeline(order))
  })
})

describe("an order's invoice steps", () => {
  const invoiced: PastOrder = { ...order, status: 'confirmed', confirmedAt: '2026-11-25T17:00:00Z' }
  const step = (at: string, action: string, invoice: HistoryRecord['invoice'], byName?: string): HistoryRecord => ({ at, action, byOffice: true, ...(byName ? { byName } : {}), ...(invoice ? { invoice } : {}) })

  it('names the invoice issued on the Invoiced before it', () => {
    const records = [step('2026-11-25T17:02:00Z', 'issue_invoice', { id: 'i56', number: '56' })]
    const shown = orderTimeline(invoiced, records)
    expect(shown.filter((entry) => entry.action === 'invoiced')).toEqual([{ at: '2026-11-25T17:00:00Z', action: 'invoiced', invoice: { id: 'i56', number: '56' } }])
  })

  it('tells a void and its replacement, each opening its own invoice, the void with why', () => {
    const records = [
      step('2026-11-25T17:02:00Z', 'issue_invoice', { id: 'i56', number: '56' }),
      step('2026-11-26T08:00:00Z', 'void_invoice', { id: 'i56', number: '56', reason: 'Wrong price' }, 'Olga'),
      step('2026-11-26T08:10:00Z', 'reissue_invoice', { id: 'i57', number: '57', replaces: '56', reason: 'Wrong price' }, 'Olga'),
    ]
    const shown = orderTimeline(invoiced, records).filter((entry) => entry.invoice)
    expect(shown.map(({ action, invoice, details }) => [action, invoice?.number, details?.[0]])).toEqual([
      ['invoiced', '56', undefined],
      ['invoiceVoided', '56', { kind: 'reason', text: 'Wrong price' }],
      ['invoiceReissued', '57', undefined],
    ])
    expect(shown[2]?.invoice?.replaces).toBe('56')
  })

  it('tells a revision under the same number, with its version', () => {
    const records = [
      step('2026-11-26T08:00:00Z', 'open_revision', { id: 'i56', number: '56', revision: 1, reason: 'Short one case' }),
      step('2026-11-26T08:10:00Z', 'revise_invoice', { id: 'i56', number: '56', revision: 2, reason: 'Short one case' }),
    ]
    expect(orderTimeline(invoiced, records).filter((entry) => entry.invoice).map(({ action, invoice }) => [action, invoice?.revision])).toEqual([
      ['invoiceCorrecting', 1],
      ['invoiceRevised', 2],
    ])
  })
})

describe("an order's money steps", () => {
  const delivered: PastOrder = { ...order, status: 'delivered', confirmedAt: '2026-11-25T17:00:00Z' }
  const rows = (money: [string, string, unknown][]) =>
    historyFrom(historyRows.parse(money.map(([at, action, step]) => ({ at, action, by_name: 'Olga', by_office: true, after: null, invoice: null, money: step }))))
  const paid = (amount: number, owedAfter: number) => ({ payment: 'p1', invoice: '63', amount_cents: amount, method: 'check', reference: '1234', received_on: '2026-12-01', owed_after_cents: owedAfter })

  it('tells a partial payment, then one that pays it in full, each with its payment to open', () => {
    const shown = orderTimeline(delivered, rows([
      ['2026-12-01T10:00:00Z', 'payment_applied', paid(50000, 31600)],
      ['2026-12-02T10:00:00Z', 'payment_applied', { ...paid(31600, 0), payment: 'p2' }],
    ])).filter((entry) => entry.money)
    expect(shown.map(({ action, by, money }) => [action, by, money && 'payment' in money ? money.payment : undefined])).toEqual([
      ['paidPart', 'Olga', 'p1'],
      ['paidInFull', 'Olga', 'p2'],
    ])
    expect(shown[0]?.money).toMatchObject({ amountCents: 50000, owedAfterCents: 31600, reference: '1234', receivedOn: '2026-12-01' })
  })

  it('tells a payment taken off, with why, and a credit memo issued and voided, each with its memo to open', () => {
    const memo = { memo: 'm1', number: 'CM-1', invoice: '63', invoice_id: 'i63', amount_cents: 38400 }
    const shown = orderTimeline(delivered, rows([
      ['2026-12-03T10:00:00Z', 'payment_reversed', { ...paid(50000, 0), owed_after_cents: undefined, kind: 'bounced', reason: 'NSF' }],
      ['2026-12-04T10:00:00Z', 'credit_memo_issued', { ...memo, note: 'Credito', lines: [{ description: 'APPLES', unit: 'CASE', quantity: 8000, reason: 'short', amount_cents: 38400 }] }],
      ['2026-12-05T10:00:00Z', 'credit_memo_voided', { ...memo, reason: 'Wrong amount' }],
    ])).filter((entry) => entry.money)
    expect(shown.map(({ action }) => action)).toEqual(['paymentTakenOff', 'credited', 'creditVoided'])
    expect(shown[0]?.money).toMatchObject({ kind: 'bounced', reason: 'NSF' })
    expect(shown[1]?.money).toMatchObject({ memo: 'm1', invoiceId: 'i63', note: 'Credito', lines: [{ description: 'APPLES', quantity: 8000, amountCents: 38400 }] })
    expect(shown[2]?.money).toMatchObject({ memo: 'm1', reason: 'Wrong amount' })
  })

  it('leaves out a money step it cannot read, and keeps the rest', () => {
    const shown = rows([['2026-12-01T10:00:00Z', 'payment_applied', { payment: 'p1' }]])
    expect(shown[0]?.money).toBeUndefined()
  })
})

describe('steps the business tucks away', () => {
  it('names the events whose steps are tucked, from the office’s records', () => {
    const records = [
      { at: '2026-12-01T10:00:00Z', action: 'submit_order', byOffice: false },
      { at: '2026-12-01T11:00:00Z', action: 'edit_line', byOffice: true, tucked: true },
      { at: '2026-12-01T12:00:00Z', action: 'payment_applied', byOffice: true, tucked: true },
    ]
    expect([...tuckedEvents(records)]).toEqual(['products_changed', 'payment'])
  })

  it('gives every step of the timeline its event, so a tucked event hides each of its steps', () => {
    expect(eventOfAction.signedWithProblems).toBe('delivered')
    expect(eventOfAction.invoiceRevised).toBe('invoice_corrected')
    expect(eventOfAction.cancelDeclined).toBe('kept')
  })
})

describe('reading the history', () => {
  it('keeps a tucked step tucked, and leaves others as they were', () => {
    const [tucked, plain] = historyFrom(historyRows.parse([
      { at: '2026-12-01T10:00:00Z', action: 'edit_line', by_name: 'Ana', by_office: true, after: null, tucked: true },
      { at: '2026-12-01T11:00:00Z', action: 'submit_order', by_name: null, by_office: false, after: null },
    ]))
    expect(tucked?.tucked).toBe(true)
    expect(plain).not.toHaveProperty('tucked')
  })
})

describe('every step the order history shows is an event people can be told of', () => {
  it.each(Object.entries(shownSteps))('%s belongs to the event its step tells of', (step, action) => {
    expect(eventOfStep(step)).toBe(eventOfAction[action])
  })
})
