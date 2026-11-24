import { describe, expect, it } from 'vitest'

import type { PastOrder } from '../index'
import { addContents, askedQuantities, contentsOf, type DraftContents, heldByOffice, mergeContents, productsWithOrder, sameContents } from '../change'

const name = { en: 'Milk', es: 'Leche' }
const unit = { en: 'Gallon', es: 'Galón' }
const line = (productId: string, quantity: number, unitPrice: number | null = 400) => ({ productId, name, unit, unitPrice, quantity })

const order = (over: Partial<PastOrder> = {}): PastOrder => ({
  reference: '1050',
  locationId: 'kitchen',
  placedBy: { name: 'Ana Ruiz', email: 'ana.ruiz@example.com' },
  sentAt: '2026-11-23T14:00:00Z',
  deliveryDate: '2026-11-24',
  status: 'sent',
  revision: 1,
  note: '',
  lines: [line('milk', 24000), line('eggs', 2000)],
  requests: [{ id: 'r1', text: 'Edible flowers', quantity: 1000 }],
  ...over,
})

const removedByOffice = { ...line('eggs', 0), change: { originalQuantity: 2000, reason: 'outOfStock' as const, changedAt: 'x' } }

describe('a sent order as a draft', () => {
  it('holds what is still on the order, and the choice behind its time', () => {
    const contents = contentsOf(order({ lines: [line('milk', 24000), removedByOffice], deliveryTime: { kind: 'period', period: 'morning', from: '06:00', to: '12:00' } }))
    expect(contents.quantities).toEqual({ milk: 24000 })
    expect(contents.deliveryTime).toEqual({ kind: 'period', period: 'morning' })
  })

  it('is the same whether a product is absent or at zero, and whatever spaces surround the note', () => {
    const contents = contentsOf(order())
    const same: DraftContents = { ...contents, quantities: { ...contents.quantities, lime: 0 }, note: ' ' }
    expect(sameContents(contents, same)).toBe(true)
    expect(sameContents(contents, { ...contents, quantities: { milk: 24000 } })).toBe(false)
    expect(sameContents(contents, { ...contents, requests: [] })).toBe(false)
    expect(sameContents(contents, { ...contents, deliveryTime: { kind: 'exact', at: '09:30' } })).toBe(false)
  })
})

describe('when the order changed while the chef had it open', () => {
  const base = contentsOf(order())

  it("keeps the chef's changes and takes in the rest", () => {
    const mine = { ...base, quantities: { milk: 30000, eggs: 2000, lime: 1000 }, note: 'Back door' }
    const latest = order({ revision: 2, deliveryDate: '2026-11-25', lines: [line('milk', 24000), line('eggs', 5000), line('rice', 1000)], requests: [] })
    expect(mergeContents(mine, base, latest)).toEqual({
      quantities: { milk: 30000, eggs: 5000, rice: 1000, lime: 1000 },
      requests: [],
      deliveryDate: '2026-11-25',
      deliveryTime: null,
      note: 'Back door',
    })
  })

  it('keeps out a product the chef took out', () => {
    const mine = { ...base, quantities: { milk: 24000 } }
    expect(mergeContents(mine, base, order({ revision: 2, note: 'x' })).quantities).toEqual({ milk: 24000 })
  })

  it('gives the office the lines it changed', () => {
    const mine = { ...base, quantities: { milk: 24000, eggs: 9000 } }
    const latest = order({ revision: 2, lines: [line('milk', 24000), removedByOffice] })
    expect(heldByOffice(latest)).toEqual(['eggs'])
    expect(mergeContents(mine, base, latest).quantities).toEqual({ milk: 24000 })
  })
})

describe('a new order added to a sent one', () => {
  it('adds the quantities, joins requests and notes, and keeps the day and time of the sent one', () => {
    const base = contentsOf(order({ note: 'Back door' }))
    const more: DraftContents = { quantities: { milk: 2000, lime: 1000 }, requests: [{ id: 'r2', text: 'Saffron', quantity: 1000 }, { id: 'r3', text: 'None', quantity: 0 }], deliveryDate: '2026-11-30', deliveryTime: { kind: 'exact', at: '09:30' }, note: 'Ripe' }
    expect(addContents(base, more)).toEqual({
      quantities: { milk: 26000, eggs: 2000, lime: 1000 },
      requests: [{ id: 'r1', text: 'Edible flowers', quantity: 1000 }, { id: 'r2', text: 'Saffron', quantity: 1000 }],
      deliveryDate: '2026-11-24',
      deliveryTime: null,
      note: 'Back door\nRipe',
    })
  })
})

describe('the products while an order is changed', () => {
  it('keeps the price it was ordered at, and a product no longer listed', () => {
    const products = [
      { id: 'milk', name, unit, categoryId: 'dairy', unitPrice: 500 },
      { id: 'queso', name, unit, categoryId: 'dairy', unitPrice: 1200 },
    ]
    const shown = productsWithOrder(products, order({ lines: [line('milk', 1000, 400), line('queso', 1000, null), line('gone', 1000, 700)] }))
    expect(shown.map((product) => [product.id, product.unitPrice])).toEqual([['milk', 400], ['queso', 1200], ['gone', 700]])
  })
})

describe('ordering again', () => {
  it('repeats what the chef asked for, whatever the office made of it', () => {
    const changedAt = '2026-11-23T15:00:00Z'
    const past = order({
      lines: [
        { ...line('romaine', 0), change: { originalQuantity: 2000, reason: 'substitution', changedAt } },
        { ...line('milk', 12000), change: { originalQuantity: 24000, changedAt } },
        { ...line('lime', 2000), added: { at: changedAt, substitutes: 'romaine' } },
        line('eggs', 2000),
      ],
    })
    expect(askedQuantities(past)).toEqual({ romaine: 2000, milk: 24000, eggs: 2000 })
  })
})
