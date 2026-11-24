import { describe, expect, it } from 'vitest'

import { applyChefChange, assertSeen, ChefChangeError, type ChangeableOrder, orderDifferences, StaleOrderError, type WantedOrder } from '../chefChanges'
import { type AddedByOffice, editLine, type LineChange } from '../orderChanges'
import { OrderStatusError } from '../orderStatus'

interface Line {
  productId: string
  unitPrice: number | null
  quantity: number
  change?: LineChange
  added?: AddedByOffice
}
interface Request {
  id: string
  text: string
  quantity: number
  unitPrice?: number | null
  change?: LineChange
  added?: AddedByOffice
}
type Order = ChangeableOrder<Line, Request>

const prices: Record<string, number | null> = { milk: 500, eggs: 900, lime: 300, queso: 1200 }

const order = (over: Partial<Order> = {}): Order => ({
  status: 'sent',
  revision: 1,
  deliveryDate: '2026-11-24',
  note: '',
  lines: [
    { productId: 'milk', unitPrice: 400, quantity: 24000 },
    { productId: 'eggs', unitPrice: 900, quantity: 2000 },
  ],
  requests: [{ id: 'r1', text: 'Edible flowers', quantity: 1000 }],
  ...over,
})

const wanted = (from: Order, over: Partial<WantedOrder> = {}): WantedOrder => ({
  revision: from.revision,
  deliveryDate: from.deliveryDate,
  deliveryTime: from.deliveryTime,
  note: from.note,
  lines: from.lines.map(({ productId, quantity }) => ({ productId, quantity })),
  requests: from.requests.map(({ id, text, quantity }) => ({ id, text, quantity })),
  ...over,
})

const change = (from: Order, over: Partial<WantedOrder> = {}, at = '2026-11-23T15:00:00Z'): Order =>
  applyChefChange<Line, Request, Order>(from, wanted(from, over), {
    newLine: (productId, quantity) => (productId in prices ? { productId, quantity, unitPrice: prices[productId] ?? null } : undefined),
    newRequest: (request) => ({ ...request }),
    at,
    by: 'Ana Ruiz',
  })

describe('changing a sent order', () => {
  it('changes a quantity, adds a product and takes one out, keeping how it was first sent', () => {
    const changed = change(order(), { lines: [{ productId: 'milk', quantity: 30000 }, { productId: 'lime', quantity: 2000 }] })
    expect(changed.lines).toEqual([
      { productId: 'milk', unitPrice: 400, quantity: 30000 },
      { productId: 'lime', unitPrice: 300, quantity: 2000 },
    ])
    expect(changed.revision).toBe(2)
    expect(changed.chefChange).toMatchObject({ at: '2026-11-23T15:00:00Z', by: 'Ana Ruiz', before: { lines: order().lines } })
  })

  it('keeps the price a product was ordered at, and never one sent by the screen', () => {
    const changed = change(order(), { lines: [{ productId: 'milk', quantity: 1000, unitPrice: 1 } as never] })
    expect(changed.lines[0]?.unitPrice).toBe(400)
  })

  it('gives a line that never had a price the one the business has set since', () => {
    const changed = change(order({ lines: [{ productId: 'queso', unitPrice: null, quantity: 1000 }] }), { lines: [{ productId: 'queso', quantity: 2000 }] })
    expect(changed.lines).toEqual([{ productId: 'queso', unitPrice: 1200, quantity: 2000 }])
  })

  it('keeps a product the business no longer lists while it stays on the order', () => {
    const old = order({ lines: [{ productId: 'gone', unitPrice: 700, quantity: 1000 }] })
    expect(change(old, { lines: [{ productId: 'gone', quantity: 3000 }] }).lines).toEqual([{ productId: 'gone', unitPrice: 700, quantity: 3000 }])
    expect(() => change(order(), { lines: [{ productId: 'gone', quantity: 1000 }] })).toThrow(ChefChangeError)
  })

  it('leaves the lines the office changed as the office left them', () => {
    const milk = editLine({ status: 'sent' }, order().lines[0] as Line, { quantity: 20000 }, '2026-11-23T14:00:00Z')
    const eggs = editLine({ status: 'sent' }, order().lines[1] as Line, { quantity: 0, reason: 'outOfStock' }, '2026-11-23T14:00:00Z')
    const changed = change(order({ lines: [milk, eggs] }), { lines: [{ productId: 'milk', quantity: 50000 }, { productId: 'eggs', quantity: 9000 }], note: 'Back door' })
    expect(changed.lines).toEqual([milk, eggs])
    expect(changed.note).toBe('Back door')
  })

  it('keeps the price the office gave a request', () => {
    const priced = order({ requests: [{ id: 'r1', text: 'Edible flowers', quantity: 1000, unitPrice: 650 }] })
    const changed = change(priced, { requests: [{ id: 'r1', text: 'Edible flowers', quantity: 4000 }, { id: 'r2', text: 'Saffron', quantity: 1000 }] })
    expect(changed.requests).toEqual([{ id: 'r1', text: 'Edible flowers', quantity: 4000, unitPrice: 650 }, { id: 'r2', text: 'Saffron', quantity: 1000 }])
  })

  it('changes the day, the time and the note, and can go back to any time', () => {
    const timed = change(order(), { deliveryDate: '2026-11-26', deliveryTime: { kind: 'exact', at: '09:30' }, note: 'Back door' })
    expect(timed).toMatchObject({ deliveryDate: '2026-11-26', deliveryTime: { kind: 'exact', at: '09:30' }, note: 'Back door' })
    expect(change(timed, { deliveryTime: undefined })).not.toHaveProperty('deliveryTime')
  })

  it('keeps the first version through later changes, and forgets it once the order is back to it', () => {
    const first = order()
    const twice = change(change(first, { note: 'One' }), { note: 'Two' }, '2026-11-23T16:00:00Z')
    expect(twice).toMatchObject({ revision: 3, chefChange: { at: '2026-11-23T16:00:00Z', before: { note: '' } } })
    const back = change(twice, { note: '' })
    expect(back.revision).toBe(4)
    expect(back).not.toHaveProperty('chefChange')
  })

  it('changes nothing when asked for the order as it is', () => {
    const same = order()
    expect(change(same)).toBe(same)
  })

  it('is refused once the office has confirmed or delivered the order', () => {
    expect(() => change(order({ status: 'confirmed' }), { note: 'x' })).toThrow(OrderStatusError)
    expect(() => change(order({ status: 'delivered' }), { note: 'x' })).toThrow(OrderStatusError)
  })

  it('is refused when the order changed since the chef saw it', () => {
    expect(() => change(order({ revision: 3 }), { revision: 2, note: 'x' })).toThrow(StaleOrderError)
    expect(() => assertSeen({ revision: 2 }, 1)).toThrow(StaleOrderError)
    expect(() => assertSeen({ revision: 2 }, 2)).not.toThrow()
  })

  it('cannot empty an order, nor take a quantity that is not whole thousandths', () => {
    expect(() => change(order(), { lines: [], requests: [] })).toThrow(ChefChangeError)
    expect(() => change(order(), { lines: [{ productId: 'milk', quantity: -1 }] })).toThrow(ChefChangeError)
    expect(() => change(order(), { lines: [{ productId: 'milk', quantity: 0.5 }] })).toThrow(ChefChangeError)
  })
})

describe('what the chef changed', () => {
  it('lists added, removed and changed lines, the day, the time and the note', () => {
    const changed = change(order(), {
      deliveryDate: '2026-11-25',
      deliveryTime: { kind: 'period', period: 'morning', from: '06:00', to: '12:00' },
      note: 'Back door',
      lines: [{ productId: 'milk', quantity: 30000 }, { productId: 'lime', quantity: 1000 }],
      requests: [],
    })
    const differences = orderDifferences(changed.chefChange!.before, changed)
    expect(differences.lines.map(({ line, from, to }) => [line.productId, from, to])).toEqual([
      ['milk', 24000, 30000],
      ['eggs', 2000, 0],
      ['lime', 0, 1000],
    ])
    expect(differences.requests.map(({ request, from, to }) => [request.text, from, to])).toEqual([['Edible flowers', 1000, 0]])
    expect(differences.day).toEqual({ from: '2026-11-24', to: '2026-11-25' })
    expect(differences.time?.from).toBeUndefined()
    expect(differences.note).toBe(true)
  })

  it('does not count what the office changed', () => {
    const before = order()
    const after = order({ lines: [editLine({ status: 'sent' }, before.lines[0] as Line, { quantity: 20000 }, 'x'), before.lines[1] as Line] })
    expect(orderDifferences(before, after)).toEqual({ lines: [], requests: [], note: false })
  })
})

describe('a line the office added', () => {
  const added = { productId: 'lime', unitPrice: 300, quantity: 2000, added: { at: '2026-11-23T16:00:00Z', substitutes: 'milk' } }
  const from = order({ lines: [...order().lines, added] })

  it('stays as the office left it, whatever the chef asks for', () => {
    const changed = change(from, { lines: [{ productId: 'milk', quantity: 30000 }, { productId: 'lime', quantity: 9000 }] })
    expect(changed.lines.find((line) => line.productId === 'lime')).toEqual(added)
  })

  it('is not something the chef changed', () => {
    expect(orderDifferences(order(), from).lines).toEqual([])
  })
})

describe('an order the chef asked to cancel', () => {
  it('cannot be changed until the office answers', () => {
    const asked = order({ cancelRequest: { at: '2026-11-23T16:00:00Z', by: 'Ana Ruiz' } })
    expect(() => change(asked, { note: 'Back door' })).toThrow(OrderStatusError)
  })
})
