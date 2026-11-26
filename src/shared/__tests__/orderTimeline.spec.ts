import { describe, expect, it } from 'vitest'

import type { PastOrder } from '@core/order'

import { deliveryProblems, orderTimeline } from '../orderTimeline'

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
