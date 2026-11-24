import { describe, expect, it } from 'vitest'

import type { OfficeOrder } from '../../../model'
import { batchTotals, filterOrders, hasChefNote, isLate, needsALook, needsPrice, totalIsPartial, nextToConfirm, orderFlags, orderNotes, otherFlags, progress, sortOrders } from '../inbox'

function order(
  reference: string,
  fields: Partial<Omit<OfficeOrder, 'requests'>> & { products?: [number | null, number][]; requests?: number[] } = {},
): OfficeOrder {
  const { products = [[100, 1000]], requests = [], ...rest } = fields
  return {
    reference,
    locationId: `loc-${reference}`,
    placedBy: { name: 'Ana Ruiz', email: 'ana@example.com' },
    location: { id: `loc-${reference}`, name: `Kitchen ${reference}`, clientName: 'Client' },
    sentAt: '2026-11-20T13:00:00Z',
    deliveryDate: '2026-11-21',
    status: 'sent',
    revision: 1,
    note: '',
    requests: requests.map((quantity, index) => ({ id: `${reference}-${index}`, text: 'Something', quantity })),
    lines: products.map(([unitPrice, quantity], index) => ({
      productId: `p${index}`,
      name: { en: 'Product', es: 'Producto' },
      unit: { en: 'Each', es: 'Unidad' },
      unitPrice,
      quantity,
    })),
    ...rest,
  }
}

const refs = (orders: OfficeOrder[]) => orders.map((item) => item.reference)

const zone = 'America/New_York'

describe('what an order needs the office to notice', () => {
  it('counts requests to the office and products without a price', () => {
    expect(orderNotes(order('a', { products: [[null, 2000], [100, 1000]], requests: [1000, 2000] }))).toEqual({
      requests: 2,
      unpriced: 1,
    })
  })

  it('ignores a request typed down to zero', () => {
    expect(orderNotes(order('a', { requests: [0] })).requests).toBe(0)
  })

  it('flags a new order with notes as needing a look, and never a confirmed one', () => {
    expect(needsALook(order('a', { requests: [1000] }))).toBe(true)
    expect(needsALook(order('b'))).toBe(false)
    expect(needsALook(order('c', { requests: [1000], status: 'confirmed' }))).toBe(false)
  })
})

describe('the order of work', () => {
  const list = [
    order('late-confirmed', { deliveryDate: '2026-11-21', status: 'confirmed', sentAt: '2026-11-20T09:00:00Z' }),
    order('sunday', { deliveryDate: '2026-11-22', sentAt: '2026-11-20T08:00:00Z' }),
    order('tomorrow-new-later', { deliveryDate: '2026-11-21', sentAt: '2026-11-20T15:00:00Z' }),
    order('tomorrow-new-early', { deliveryDate: '2026-11-21', sentAt: '2026-11-20T12:00:00Z' }),
  ]

  it('puts the soonest delivery first, then new before confirmed, then the oldest sent', () => {
    expect(refs(sortOrders(list, { key: 'work', direction: 'asc' }, 'en'))).toEqual([
      'tomorrow-new-early',
      'tomorrow-new-later',
      'late-confirmed',
      'sunday',
    ])
  })

  it('puts past deliveries after upcoming ones, most recent first', () => {
    const mixed = [
      order('october', { deliveryDate: '2026-10-17', status: 'delivered' }),
      order('november', { deliveryDate: '2026-11-12', status: 'delivered' }),
      order('tomorrow', { deliveryDate: '2026-11-21' }),
      order('today', { deliveryDate: '2026-11-20', status: 'confirmed' }),
    ]
    expect(refs(sortOrders(mixed, { key: 'work', direction: 'asc' }, 'en', '2026-11-20'))).toEqual([
      'today',
      'tomorrow',
      'november',
      'october',
    ])
  })

  it('puts late orders first, the most overdue at the top', () => {
    const mixed = [
      order('tomorrow', { deliveryDate: '2026-11-21' }),
      order('late-yesterday', { deliveryDate: '2026-11-19' }),
      order('delivered', { deliveryDate: '2026-11-12', status: 'delivered' }),
      order('late-last-week', { deliveryDate: '2026-11-13' }),
    ]
    expect(refs(sortOrders(mixed, { key: 'work', direction: 'asc' }, 'en', '2026-11-20'))).toEqual([
      'late-last-week',
      'late-yesterday',
      'tomorrow',
      'delivered',
    ])
  })

  it('sorts by when an order was placed', () => {
    const list = [order('later', { sentAt: '2026-11-20T15:00:00Z' }), order('earlier', { sentAt: '2026-11-20T09:00:00Z' })]
    expect(refs(sortOrders(list, { key: 'placed', direction: 'asc' }, 'en'))).toEqual(['earlier', 'later'])
  })

  it('sorts by when an order was delivered, undelivered ones last', () => {
    const list = [
      order('not-yet', { status: 'confirmed' }),
      order('friday', { status: 'delivered', deliveredAt: '2026-11-20T15:30:00Z' }),
      order('monday', { status: 'delivered', deliveredAt: '2026-11-16T15:30:00Z' }),
    ]
    expect(refs(sortOrders(list, { key: 'delivered', direction: 'asc' }, 'en'))).toEqual(['monday', 'friday', 'not-yet'])
    expect(refs(sortOrders(list, { key: 'delivered', direction: 'desc' }, 'en'))).toEqual(['friday', 'monday', 'not-yet'])
  })

  it('sorts by a column either way, using the work order to break ties', () => {
    const totals = [order('small', { products: [[100, 1000]] }), order('big', { products: [[5000, 1000]] })]
    expect(refs(sortOrders(totals, { key: 'total', direction: 'desc' }, 'en'))).toEqual(['big', 'small'])
    expect(refs(sortOrders(totals, { key: 'total', direction: 'asc' }, 'en'))).toEqual(['small', 'big'])
  })

  it('sorts locations alphabetically in the screen language', () => {
    const named = [
      order('z', { location: { id: 'z', name: 'Zeta', clientName: 'Client' } }),
      order('a', { location: { id: 'a', name: 'Álamo', clientName: 'Client' } }),
    ]
    expect(refs(sortOrders(named, { key: 'location', direction: 'asc' }, 'es'))).toEqual(['a', 'z'])
  })
})

describe('the filters', () => {
  const today = '2026-11-20'
  const list = [
    order('new-clean', { deliveryDate: '2026-11-21' }),
    order('new-flagged', { deliveryDate: '2026-11-21', requests: [1000] }),
    order('new-late', { deliveryDate: '2026-11-19' }),
    order('confirmed', { status: 'confirmed' }),
    order('delivered', { status: 'delivered' }),
  ]

  it('shows as ready the new orders with nothing to look at that are not late', () => {
    expect(refs(filterOrders(list, 'ready', today))).toEqual(['new-clean'])
  })

  it('shows as needing a look the new orders with something unpriced, and the late ones', () => {
    expect(refs(filterOrders(list, 'needsLook', today))).toEqual(['new-flagged', 'new-late'])
  })

  it('splits every new order between ready and needing a look, never both', () => {
    const ready = refs(filterOrders(list, 'ready', today))
    const look = refs(filterOrders(list, 'needsLook', today))
    expect([...ready, ...look].sort()).toEqual(refs(list.filter((item) => item.status === 'sent')).sort())
    expect(ready.filter((reference) => look.includes(reference))).toEqual([])
  })

  it('shows as invoiced the delivered orders too, and everything under All', () => {
    expect(refs(filterOrders(list, 'confirmed', today))).toEqual(['confirmed', 'delivered'])
    expect(filterOrders(list, 'all', today)).toHaveLength(5)
  })
})

describe('what comes next after confirming', () => {
  const view = [order('a'), order('b', { status: 'confirmed' }), order('c'), order('d')]

  it('moves to the next unconfirmed order further down', () => {
    expect(nextToConfirm(view, 'a')?.reference).toBe('c')
  })

  it('goes back to the first unconfirmed order above when none is left below', () => {
    expect(nextToConfirm(view, 'd')?.reference).toBe('a')
  })

  it('has nothing next when every other order is confirmed', () => {
    expect(nextToConfirm([order('a'), order('b', { status: 'confirmed' })], 'a')).toBeUndefined()
  })
})

describe('the day’s progress', () => {
  it('counts orders still to be delivered, and how many of them are confirmed', () => {
    const list = [
      order('a', { status: 'confirmed' }),
      order('b'),
      order('c'),
      order('old', { deliveryDate: '2026-11-15', status: 'delivered' }),
    ]
    expect(progress(list, '2026-11-20', zone)).toEqual({ confirmed: 1, total: 3 })
  })
})

describe('a late order', () => {
  const today = '2026-11-20'

  it('is one still waiting to be confirmed after its delivery day has passed', () => {
    expect(isLate(order('late', { deliveryDate: '2026-11-19' }), today)).toBe(true)
  })

  it('is not one delivering today or later', () => {
    expect(isLate(order('today', { deliveryDate: '2026-11-20' }), today)).toBe(false)
  })

  it('is not one already confirmed or delivered', () => {
    expect(isLate(order('confirmed', { deliveryDate: '2026-11-19', status: 'confirmed' }), today)).toBe(false)
    expect(isLate(order('delivered', { deliveryDate: '2026-11-19', status: 'delivered' }), today)).toBe(false)
  })

  it('cannot be told without today', () => {
    expect(isLate(order('late', { deliveryDate: '2026-11-19' }), undefined)).toBe(false)
  })
})

describe('a partial total', () => {
  it('is one that leaves out a product without a price', () => {
    expect(totalIsPartial(order('a', { products: [[100, 1000], [null, 2000]] }))).toBe(true)
  })

  it('is one that leaves out a request the office has not priced', () => {
    expect(totalIsPartial(order('b', { requests: [1000] }))).toBe(true)
  })

  it('is not one where everything has a price', () => {
    expect(totalIsPartial(order('c'))).toBe(false)
  })
})

describe('a note from the chef', () => {
  it('is said until the order is delivered', () => {
    expect(hasChefNote(order('a', { note: 'Back door' }))).toBe(true)
    expect(hasChefNote(order('b', { note: 'Back door', status: 'confirmed' }))).toBe(true)
    expect(hasChefNote(order('c', { note: 'Back door', status: 'delivered' }))).toBe(false)
    expect(hasChefNote(order('d'))).toBe(false)
  })

  it('leaves the order where it was: Ready when nothing else needs a look', () => {
    expect(needsALook(order('a', { note: 'Back door' }))).toBe(false)
    expect(refs(filterOrders([order('a', { note: 'Back door' })], 'ready', '2026-11-20'))).toEqual(['a'])
  })
})

describe("an order's flags", () => {
  const today = '2026-11-21'

  it('start with where the order stands', () => {
    expect(orderFlags(order('a'), today)).toEqual(['sent'])
    expect(orderFlags(order('b', { status: 'confirmed' }), today)).toEqual(['confirmed'])
    expect(otherFlags(order('c'), today)).toEqual([])
  })

  it('say each thing that qualifies it, once', () => {
    const busy = order('a', { deliveryDate: '2026-11-20', products: [[null, 1000], [null, 2000]], requests: [1000, 1000], note: 'Back door' })
    expect(otherFlags(busy, today)).toEqual(['late', 'unpriced', 'request', 'note'])
  })

  it('say once that it was changed: by the client until it is invoiced, by the office until it is delivered', () => {
    const base = order('a')
    const before = { deliveryDate: base.deliveryDate, note: '', lines: base.lines, requests: [] }
    const lines = base.lines.map((line) => ({ ...line, change: { originalQuantity: 2000, changedAt: '2026-11-20T15:00:00Z' } }))
    const changed = { lines, chefChange: { at: '2026-11-20T14:00:00Z', by: 'Ana Ruiz', before } }
    expect(otherFlags(order('a', changed), today)).toEqual(['changed'])
    expect(otherFlags(order('a', { chefChange: changed.chefChange }), today)).toEqual(['changed'])
    expect(otherFlags(order('a', { chefChange: changed.chefChange, status: 'confirmed' }), today)).toEqual(['confirmed'])
    expect(otherFlags(order('a', { moved: { from: '2026-11-19', at: '2026-11-20T15:00:00Z' } }), today)).toEqual(['changed'])
    expect(otherFlags(order('a', { ...changed, status: 'confirmed' }), today)).toEqual(['confirmed', 'changed'])
    expect(otherFlags(order('a', { ...changed, status: 'delivered' }), today)).toEqual(['confirmed', 'delivered'])
  })
})

describe('an order the kitchen asked to cancel', () => {
  const today = '2026-11-20'
  const asked = order('a', { cancelRequest: { at: '2026-11-20T14:00:00Z', by: 'Ana Ruiz' } })

  it('is never ready, and says so first', () => {
    expect(refs(filterOrders([asked, order('b')], 'ready', today))).toEqual(['b'])
    expect(refs(filterOrders([asked, order('b')], 'needsLook', today))).toEqual(['a'])
    expect(orderFlags(asked, today)).toEqual(['sent', 'cancelAsked'])
  })

  it('is ready again once the office keeps it', () => {
    const kept = { ...asked, cancelRequest: { at: '2026-11-20T14:00:00Z', by: 'Ana Ruiz', keptAt: '2026-11-20T15:00:00Z' } }
    expect(refs(filterOrders([kept], 'ready', today))).toEqual(['a'])
    expect(orderFlags(kept, today)).toEqual(['sent'])
  })

  it('is out of the way once canceled', () => {
    const canceled = order('a', { status: 'canceled', products: [[null, 1000]], note: 'Back door' })
    expect(orderFlags(canceled, today)).toEqual(['canceled'])
    expect(refs(filterOrders([canceled], 'all', today))).toEqual(['a'])
    expect(progress([canceled, order('b')], today, zone)).toEqual({ confirmed: 0, total: 1 })
  })
})

describe('an order with nothing to invoice', () => {
  it('is not ready, even with every line removed', () => {
    const removed = order('a', { products: [[100, 0]] })
    expect(refs(filterOrders([removed], 'ready', '2026-11-20'))).toEqual([])
  })
})

describe('a delivered order', () => {
  it('says it was invoiced too', () => {
    expect(orderFlags(order('a', { status: 'delivered' }), '2026-11-20')).toEqual(['confirmed', 'delivered'])
  })
})

describe('an order invoiced without a price', () => {
  const today = '2026-11-20'
  const unpriced = order('a', { status: 'confirmed', products: [[100, 1000], [null, 2000]] })

  it('stays to be looked at until it is priced, and is still invoiced', () => {
    expect(needsPrice(unpriced)).toBe(true)
    expect(refs(filterOrders([unpriced], 'needsLook', today))).toEqual(['a'])
    expect(refs(filterOrders([unpriced], 'confirmed', today))).toEqual(['a'])
    expect(otherFlags(unpriced, today)).toEqual(['confirmed', 'unpriced'])
  })

  it('stays once delivered too', () => {
    const delivered = order('a', { status: 'delivered', products: [[100, 1000], [null, 2000]] })
    expect(needsPrice(delivered)).toBe(true)
    expect(refs(filterOrders([delivered], 'needsLook', today))).toEqual(['a'])
    expect(otherFlags(delivered, today)).toEqual(['confirmed', 'delivered', 'unpriced'])
  })

  it('leaves once every line has one, and a request counts too', () => {
    const priced = order('a', { status: 'confirmed' })
    expect(refs(filterOrders([priced], 'needsLook', today))).toEqual([])
    expect(needsPrice(order('b', { status: 'confirmed', requests: [1000] }))).toBe(true)
    expect(needsPrice(order('c', { status: 'canceled', products: [[null, 1000]] }))).toBe(false)
  })
})

describe('the progress of a day with a late order', () => {
  it('counts it, so the bar is never full while one waits', () => {
    const list = [order('late', { deliveryDate: '2026-11-18' }), order('done', { status: 'confirmed' })]
    expect(progress(list, '2026-11-20', zone)).toEqual({ confirmed: 1, total: 2 })
  })

  it('keeps it the business’s day it is confirmed, so the count moves on, and not after', () => {
    // Nine in the evening of the 20th in Miami, already the 21st elsewhere.
    const late = order('late', { deliveryDate: '2026-11-18', status: 'confirmed', confirmedAt: '2026-11-21T02:00:00.000Z' })
    expect(progress([late, order('next')], '2026-11-20', zone)).toEqual({ confirmed: 1, total: 2 })
    expect(progress([late, order('next', { deliveryDate: '2026-11-21' })], '2026-11-21', zone)).toEqual({ confirmed: 0, total: 1 })
  })
})

describe('what invoicing several orders takes', () => {
  it('adds their totals and counts their clients, one with two kitchens once', () => {
    const at = (id: string, clientName: string) => ({ id, name: id, clientName })
    const list = [
      order('a', { products: [[100, 2000]], location: at('main', 'Hospital') }),
      order('b', { products: [[250, 1000]], location: at('cafe', 'Hospital') }),
      order('c', { products: [[50, 1000]], location: at('banquets', 'Hotel') }),
    ]
    expect(batchTotals(list)).toEqual({ total: 500, clients: 2 })
  })
})
