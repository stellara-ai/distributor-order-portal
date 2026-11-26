import { describe, expect, it } from 'vitest'

import { type DriveLine, type DriveOrder, loadProgress, pickByProduct, pickByStop, routeLink, stopCalls, stopItems, stopsOf } from '../pickList.ts'

const produce = { id: 'cat-produce', name: { en: 'Produce', es: 'Frutas y verduras' }, position: 0 }
const dairy = { id: 'cat-dairy', name: { en: 'Dairy', es: 'Lácteos' }, position: 1 }

function line(id: string, productId: string | undefined, en: string, quantity: number, extra: Partial<DriveLine> = {}): DriveLine {
  return { id, ...(productId ? { productId } : {}), name: { en, es: `${en} (es)` }, unit: { en: 'Case', es: 'Caja' }, quantity, ...extra }
}

let sent = 0
function order(reference: string, place: string, lines: DriveLine[], extra: Partial<DriveOrder> = {}): DriveOrder {
  sent += 1
  return {
    reference,
    location: { id: `loc-${place}`, name: place, clientName: 'Client', address: [], contacts: [] },
    placedBy: 'Ana',
    sentAt: `2026-11-26T10:${String(sent).padStart(2, '0')}:00Z`,
    status: 'confirmed',
    invoiced: true,
    needsPrice: false,
    revision: 1,
    lines,
    ...extra,
  }
}

describe('the stops', () => {
  it('are places: every order still to go at one place is one stop', () => {
    const stops = stopsOf([order('1001', 'Coral', []), order('1002', 'Palmetto', []), order('1003', 'Coral', [])])
    expect(stops.map((stop) => [stop.location.name, stop.orders.map((o) => o.reference)])).toEqual([
      ['Coral', ['1001', '1003']],
      ['Palmetto', ['1002']],
    ])
  })

  it('show a place twice only when more was ordered after a delivery, the delivered one after the rest', () => {
    const stops = stopsOf([
      order('1001', 'Coral', [], { status: 'delivered', deliveredAt: '2026-11-26T12:00:00Z' }),
      order('1002', 'Coral', [], { status: 'delivered', deliveredAt: '2026-11-26T13:00:00Z' }),
      order('1003', 'Coral', []),
      order('1004', 'Palmetto', []),
    ])
    expect(stops.map((stop) => [stop.location.name, stop.delivered, stop.orders.length])).toEqual([
      ['Coral', false, 1],
      ['Palmetto', false, 1],
      ['Coral', true, 2],
    ])
    expect(stops[2]?.deliveredAt).toBe('2026-11-26T13:00:00Z')
  })

  it('are driven by the earliest time asked for at each place; any time comes last', () => {
    const stops = stopsOf([
      order('1001', 'Any time', []),
      order('1002', 'Afternoon', [], { deliveryTime: { kind: 'period', period: 'afternoon', from: '12:00', to: '17:00' } }),
      order('1003', 'Any time', [], { deliveryTime: { kind: 'exact', at: '09:00' } }),
    ])
    expect(stops.map((stop) => stop.location.name)).toEqual(['Any time', 'Afternoon'])
    expect(stops[0]?.deliveryTime).toEqual({ kind: 'exact', at: '09:00' })
  })

  it('sum what a stop takes over its orders, product by product', () => {
    const [stop] = stopsOf([order('1001', 'Coral', [line('a', 'tomato', 'Tomatoes', 2000)]), order('1002', 'Coral', [line('b', 'tomato', 'Tomatoes', 1000), line('c', 'milk', 'Milk', 1000)])])
    expect(stopItems(stop as never).map((item) => [item.name.en, item.total, item.lineIds])).toEqual([
      ['Tomatoes', 3000, ['a', 'b']],
      ['Milk', 1000, ['c']],
    ])
  })
})

describe('loading by product', () => {
  const orders = [
    order('1001', 'Main kitchen', [line('a1', 'tomato', 'Tomatoes', 2000, { category: produce }), line('a2', 'milk', 'Milk', 1000, { category: dairy }), line('a3', undefined, 'Saffron', 1000)]),
    order('1002', 'Cafeteria', [line('b1', 'tomato', 'Tomatoes', 3000, { category: produce }), line('b2', 'apple', 'Apples', 0, { category: produce })], {
      deliveryTime: { kind: 'exact', at: '08:00' },
    }),
    order('1003', 'Main kitchen', [line('a4', 'tomato', 'Tomatoes', 1000, { category: produce })]),
    order('1004', 'Already done', [line('c1', 'tomato', 'Tomatoes', 9000, { category: produce })], { status: 'delivered' }),
  ]

  it('sums each product over the stops still to go, one split per place, by category, requests last', () => {
    const groups = pickByProduct(orders, 'en')
    expect(groups.map((group) => group.key)).toEqual(['cat-produce', 'cat-dairy', 'requests'])
    const [tomatoes] = groups[0]?.products ?? []
    expect(tomatoes?.total).toBe(6000)
    expect(tomatoes?.split.map((part) => [part.locationName, part.quantity])).toEqual([
      ['Cafeteria', 3000],
      ['Main kitchen', 3000],
    ])
    expect(tomatoes?.lineIds.sort()).toEqual(['a1', 'a4', 'b1'])
  })

  it('counts a product loaded only when every line of it is, as it is now', () => {
    const tick = (ids: string[], quantityOf = (l: DriveLine) => l.quantity) => orders.map((o) => ({ ...o, lines: o.lines.map((l) => (ids.includes(l.id) ? { ...l, loaded: quantityOf(l) } : l)) }))
    expect(pickByProduct(tick(['a1', 'b1']), 'en')[0]?.products[0]?.loaded).toBe(false)
    expect(pickByProduct(tick(['a1', 'a4', 'b1']), 'en')[0]?.products[0]).toMatchObject({ loaded: true, changed: false })
    expect(loadProgress(pickByProduct(tick(['a1', 'a4', 'b1']), 'en'))).toEqual({ loaded: 1, total: 3 })
  })

  it('takes a line the office changed after loading off the truck, and says so', () => {
    const changed = orders.map((o) => ({ ...o, lines: o.lines.map((l) => (['a1', 'a4', 'b1'].includes(l.id) ? { ...l, loaded: l.id === 'a1' ? 1000 : l.quantity } : l)) }))
    expect(pickByProduct(changed, 'en')[0]?.products[0]).toMatchObject({ loaded: false, changed: true })
  })

  it("sorts names in the person's language", () => {
    const named = [order('1001', 'K', [line('x', 'p1', 'Zucchini', 1000, { category: produce, name: { en: 'Zucchini', es: 'Calabacín' } }), line('y', 'p2', 'Avocado', 1000, { category: produce, name: { en: 'Avocado', es: 'Aguacate' } })])]
    expect(pickByProduct(named, 'es')[0]?.products.map((p) => p.name.es)).toEqual(['Aguacate', 'Calabacín'])
  })
})

describe('loading by stop', () => {
  it('lists the last stop first, one block per place, and leaves out delivered stops and empty lines', () => {
    const orders = [
      order('1001', 'First', [line('a', 'p', 'Tomatoes', 1000)], { deliveryTime: { kind: 'exact', at: '08:00' } }),
      order('1002', 'Second', [line('b', 'p', 'Tomatoes', 1000, { loaded: 1000 }), line('c', 'q', 'Milk', 0)], { deliveryTime: { kind: 'exact', at: '10:00' } }),
      order('1003', 'Second', [line('e', 'p', 'Tomatoes', 2000)]),
      order('1004', 'Done', [line('d', 'p', 'Tomatoes', 1000)], { status: 'delivered' }),
    ]
    const byStop = pickByStop(orders)
    expect(byStop.map(({ stop, number }) => [stop.location.name, number])).toEqual([
      ['Second', 2],
      ['First', 1],
    ])
    expect(byStop[0]?.items.map((item) => [item.total, item.loaded])).toEqual([[3000, false]])
  })
})

describe("the driver's own order", () => {
  it('comes first, a place not in it after the rest by time, and delivered stops last', () => {
    const orders = [
      order('1001', 'A', [line('a', 'p', 'Tomatoes', 1000)], { deliveryTime: { kind: 'exact', at: '08:00' } }),
      order('1002', 'B', [line('b', 'p', 'Tomatoes', 1000)]),
      order('1003', 'C', [line('c', 'p', 'Tomatoes', 1000)]),
      order('1004', 'D', [], { status: 'delivered', deliveredAt: '2026-11-26T12:00:00Z' }),
    ]
    expect(stopsOf(orders, ['loc-C', 'loc-B']).map((stop) => stop.location.name)).toEqual(['C', 'B', 'A', 'D'])
    expect(pickByStop(orders, ['loc-C', 'loc-B']).map(({ stop, number }) => [stop.location.name, number])).toEqual([
      ['A', 3],
      ['B', 2],
      ['C', 1],
    ])
  })
})

describe('the route in Google Maps', () => {
  const at = (name: string, street: string, extra: Partial<DriveOrder> = {}) =>
    order(String(Math.random()), name, [], { location: { id: `loc-${name}`, name, clientName: 'C', address: [street, 'Miami, FL'], contacts: [] }, ...extra })

  it('runs from where the phone is through the next stops to deliver, four at most, in order', () => {
    const stops = stopsOf([at('A', '1 A St'), at('B', '2 B St'), at('C', '3 C St'), at('D', '4 D St'), at('E', '5 E St'), at('Z', '9 Z St', { status: 'delivered' })])
    const link = new URL(routeLink(stops) ?? '')
    expect(link.searchParams.get('origin')).toBeNull()
    expect(link.searchParams.get('waypoints')).toBe('1 A St, Miami, FL|2 B St, Miami, FL|3 C St, Miami, FL')
    expect(link.searchParams.get('destination')).toBe('4 D St, Miami, FL')
    expect(link.searchParams.get('travelmode')).toBe('driving')
  })

  it('is one destination for a single stop, and nothing when all are delivered', () => {
    expect(new URL(routeLink(stopsOf([at('A', '1 A St')])) ?? '').searchParams.get('waypoints')).toBeNull()
    expect(routeLink(stopsOf([at('A', '1 A St', { status: 'delivered' })]))).toBeUndefined()
  })
})

describe('whom to call at a stop', () => {
  it("lists the place's people, then each order's sender, each number once", () => {
    const place = { id: 'loc-Coral', name: 'Coral', clientName: 'C', address: [], contacts: [{ name: 'Dock', role: 'receives', phone: '+13055550100' }, { name: 'Chef desk', role: 'orders', phone: '+13055550101' }] }
    const [stop] = stopsOf([
      order('1001', 'Coral', [], { location: place, placedBy: 'Grace', placedByPhone: '+13055550111' }),
      order('1002', 'Coral', [], { location: place, placedBy: 'Luis', placedByPhone: '(305) 555-0100' }),
      order('1003', 'Coral', [], { location: place, placedBy: 'Ana' }),
    ])
    expect(stopCalls(stop as never).map((call) => [call.name, call.kind, call.reference])).toEqual([
      ['Dock', 'receives', undefined],
      ['Chef desk', 'orders', undefined],
      ['Grace', 'sender', '1001'],
    ])
  })
})
