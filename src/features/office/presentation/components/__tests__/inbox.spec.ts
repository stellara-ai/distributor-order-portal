import { describe, expect, it } from 'vitest'

import type { OfficeOrder } from '../../../model'
import { awaitingInvoice, batchTotals, filterIn, filterOrders, hasChefNote, isLate, isSettled, listFlags, needsALook, needsPrice, totalIsPartial, orderFlags, orderNotes, sortOrders } from '../inbox'

function order(
  reference: string,
  fields: Partial<Omit<OfficeOrder, 'requests'>> & { products?: [number | null, number][]; requests?: number[] } = {},
): OfficeOrder {
  const { products = [[100, 1000]], requests = [], ...rest } = fields
  return {
    reference,
    invoiced: false,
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

  it('sorts by order number, as a number', () => {
    const numbered = [order('1000'), order('999'), order('1042')]
    expect(refs(sortOrders(numbered, { key: 'reference', direction: 'asc' }, 'es'))).toEqual(['999', '1000', '1042'])
    expect(refs(sortOrders(numbered, { key: 'reference', direction: 'desc' }, 'es'))).toEqual(['1042', '1000', '999'])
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

  it('shows as unpaid the invoiced orders that still owe, in part or in whole', () => {
    const money = (owedCents: number, paidCents: number) => ({ invoiceId: 'i', clientId: 'c', status: owedCents === 0 ? ('paid' as const) : paidCents > 0 ? ('partly_paid' as const) : ('unpaid' as const), totalCents: owedCents + paidCents, paidCents, owedCents, dueOn: '2026-12-21', daysOverdue: 0 })
    const owing = [
      order('owes-all', { status: 'confirmed', invoiced: true, payment: money(1000, 0) }),
      order('owes-part', { status: 'delivered', invoiced: true, payment: money(400, 600) }),
      order('paid', { status: 'delivered', invoiced: true, payment: money(0, 1000) }),
      order('not-invoiced'),
    ]
    expect(refs(filterOrders(owing, 'unpaid', today))).toEqual(['owes-all', 'owes-part'])
  })

  it('shows as invoiced the delivered orders too, and everything under All', () => {
    expect(refs(filterOrders(list, 'confirmed', today))).toEqual(['confirmed', 'delivered'])
    expect(filterOrders(list, 'all', today)).toHaveLength(5)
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
  })

  it('say each thing that qualifies it, once', () => {
    const busy = order('a', { deliveryDate: '2026-11-20', products: [[null, 1000], [null, 2000]], requests: [1000, 1000], note: 'Back door' })
    expect(orderFlags(busy, today)).toEqual(['sent', 'late', 'unpriced', 'request', 'note'])
  })

  it('say it needs a look until the office marks it handled', () => {
    const signed = { status: 'delivered' as const, invoiced: true }
    expect(orderFlags(order('a', { ...signed, look: {} }), today)).toContain('needsLook')
    expect(orderFlags(order('a', { ...signed, look: { handledBy: 'Ana', handledAt: '2026-11-21T15:00:00Z' } }), today)).not.toContain('needsLook')
    expect(orderFlags(order('a', signed), today)).not.toContain('needsLook')
  })

  it('say once that it was changed: by the client until it is invoiced, by the office until it is delivered', () => {
    const base = order('a')
    const before = { deliveryDate: base.deliveryDate, note: '', lines: base.lines, requests: [] }
    const lines = base.lines.map((line) => ({ ...line, change: { originalQuantity: 2000, changedAt: '2026-11-20T15:00:00Z' } }))
    const changed = { lines, chefChange: { at: '2026-11-20T14:00:00Z', by: 'Ana Ruiz', before } }
    expect(orderFlags(order('a', changed), today)).toEqual(['sent', 'changed'])
    expect(orderFlags(order('a', { chefChange: changed.chefChange }), today)).toEqual(['sent', 'changed'])
    expect(orderFlags(order('a', { chefChange: changed.chefChange, status: 'confirmed' }), today)).toEqual(['confirmed'])
    expect(orderFlags(order('a', { moved: { from: '2026-11-19', at: '2026-11-20T15:00:00Z' } }), today)).toEqual(['sent', 'changed'])
    expect(orderFlags(order('a', { ...changed, status: 'confirmed' }), today)).toEqual(['confirmed', 'changed'])
    expect(orderFlags(order('a', { ...changed, status: 'delivered' }), today)).toEqual(['confirmed', 'delivered'])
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
    expect(orderFlags(unpriced, today)).toEqual(['confirmed', 'unpriced'])
  })

  it('stays once delivered too', () => {
    const delivered = order('a', { status: 'delivered', products: [[100, 1000], [null, 2000]] })
    expect(needsPrice(delivered)).toBe(true)
    expect(refs(filterOrders([delivered], 'needsLook', today))).toEqual(['a'])
    expect(orderFlags(delivered, today)).toEqual(['confirmed', 'delivered', 'unpriced'])
  })

  it('leaves once every line has one, and a request counts too', () => {
    const priced = order('a', { status: 'confirmed' })
    expect(refs(filterOrders([priced], 'needsLook', today))).toEqual([])
    expect(needsPrice(order('b', { status: 'confirmed', requests: [1000] }))).toBe(true)
    expect(needsPrice(order('c', { status: 'canceled', products: [[null, 1000]] }))).toBe(false)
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

describe('the view named in the address', () => {
  it('is one of the four, or none', () => {
    expect(filterIn({ view: 'ready' })).toBe('ready')
    expect(filterIn({ view: 'needsLook', order: '1042' })).toBe('needsLook')
    expect(filterIn({ view: 'nonsense' })).toBeUndefined()
    expect(filterIn({ view: ['ready'] })).toBeUndefined()
    expect(filterIn({})).toBeUndefined()
  })
})

describe('an order sent back to be invoiced', () => {
  const correcting = { invoiceId: 'i75', number: '75', method: 'void_and_replace' as const, reason: 'Otra orden' }
  const today = '2026-11-20'

  it('waits to be invoiced again: a new one as Ready, a delivered one too, and leaves Invoiced', () => {
    const back = order('1073', { correcting, invoiceVoided: true })
    const delivered = order('1074', { status: 'delivered', correcting, invoiceVoided: true, deliveredAt: '2026-11-21T10:00:00Z' })
    const kept = order('1075', { status: 'delivered', invoiced: true, confirmedAt: '2026-11-20T15:00:00Z', invoiceVoided: true })
    const all = [back, delivered, kept]
    expect(refs(filterOrders(all, 'ready', today))).toEqual(['1073', '1074'])
    expect(refs(filterOrders(all, 'confirmed', today))).toEqual(['1075'])
    expect(awaitingInvoice(delivered)).toBe(true)
    expect(awaitingInvoice({ ...delivered, confirmedAt: '2026-11-21T11:00:00Z' })).toBe(false)
  })

  it('says its invoice was voided, for good, and where it stands', () => {
    expect(orderFlags(order('1073', { correcting, invoiceVoided: true }), today)).toEqual(['sent', 'invoiceVoided'])
    expect(orderFlags(order('1074', { status: 'delivered', correcting, invoiceVoided: true }), today)).toEqual(['sent', 'delivered', 'invoiceVoided'])
    expect(orderFlags(order('1075', { status: 'delivered', invoiced: true, confirmedAt: '2026-11-20T15:00:00Z', invoiceVoided: true }), today)).toEqual(['confirmed', 'delivered', 'invoiceVoided'])
  })
})

describe('a credited order', () => {
  const today = '2026-12-07'
  const payment = { invoiceId: 'i63', clientId: 'c1', status: 'unpaid' as const, totalCents: 120000, paidCents: 0, owedCents: 81600, dueOn: '2027-01-06', daysOverdue: 0 }
  const delivered = { status: 'delivered' as const, invoiced: true, confirmedAt: '2026-12-01T15:00:00Z' }

  it('says Credited while a memo is in force, and nothing when none is', () => {
    expect(orderFlags(order('1070', { ...delivered, payment: { ...payment, creditedCents: 38400 } }), today)).toContain('credited')
    expect(orderFlags(order('1071', { ...delivered, payment }), today)).not.toContain('credited')
  })

  it('is settled once delivered and owing nothing, so its voided invoice and credit read as history', () => {
    expect(isSettled(order('1070', { ...delivered, payment: { ...payment, creditedCents: 38400 } }))).toBe(false)
    expect(isSettled(order('1070', { ...delivered, payment: { ...payment, status: 'paid', owedCents: 0 } }))).toBe(true)
    expect(isSettled(order('1072', { status: 'confirmed', invoiced: true, payment: { ...payment, status: 'paid', owedCents: 0 } }))).toBe(false)
    expect(isSettled(order('1073', delivered))).toBe(false)
  })
})

describe('an overdue order', () => {
  const today = '2026-12-07'
  const payment = { invoiceId: 'i63', clientId: 'c1', status: 'unpaid' as const, totalCents: 120000, paidCents: 0, owedCents: 120000, dueOn: '2026-12-01', daysOverdue: 6 }
  const delivered = { status: 'delivered' as const, invoiced: true, confirmedAt: '2026-11-01T15:00:00Z', invoiceNumber: '63' }

  it('says Overdue on the order while it owes past its due day, and not once paid', () => {
    expect(orderFlags(order('1080', { ...delivered, payment }), today)).toContain('overdue')
    expect(orderFlags(order('1080', { ...delivered, payment: { ...payment, status: 'paid', owedCents: 0 } }), today)).not.toContain('overdue')
    expect(orderFlags(order('1081', { ...delivered, payment: { ...payment, daysOverdue: 0 } }), today)).not.toContain('overdue')
  })

  it('leaves it to the payment under the invoice number in a list', () => {
    expect(listFlags(order('1080', { ...delivered, payment }), today, true)).not.toContain('overdue')
    expect(listFlags(order('1080', { ...delivered, payment }), today, false)).toContain('overdue')
  })
})

describe('the invoice number in the lists', () => {
  const today = '2026-11-21'
  const invoiced = order('a', { status: 'confirmed', invoiced: true, invoiceNumber: '2041' })
  const delivered = order('b', { status: 'delivered', invoiced: true, invoiceNumber: '2042' })

  it('says it is invoiced, so the status leaves out Invoiced where the number shows', () => {
    expect(listFlags(invoiced, today, true)).toEqual([])
    expect(listFlags(delivered, today, true)).toEqual(['delivered'])
    expect(listFlags(invoiced, today, false)).toEqual(['confirmed'])
  })

  it('keeps Invoiced where no number is shown, as while a price is missing', () => {
    expect(listFlags(order('c', { status: 'confirmed' }), today, true)).toEqual(['confirmed'])
  })

  it('sorts by number, with orders not invoiced last either way round', () => {
    const list = [order('x'), order('y', { invoiceNumber: '2100' }), order('z', { invoiceNumber: '990' })]
    expect(refs(sortOrders(list, { key: 'invoice', direction: 'asc' }, 'en', today))).toEqual(['z', 'y', 'x'])
    expect(refs(sortOrders(list, { key: 'invoice', direction: 'desc' }, 'en', today))).toEqual(['y', 'z', 'x'])
  })
})
