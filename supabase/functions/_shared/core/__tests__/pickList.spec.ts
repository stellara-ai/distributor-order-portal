import { describe, expect, it } from 'vitest'

import { type DriveLine, type DriveStop, loadProgress, pickByProduct, pickByStop, stopsInOrder } from '../pickList.ts'

const produce = { id: 'cat-produce', name: { en: 'Produce', es: 'Frutas y verduras' }, position: 0 }
const dairy = { id: 'cat-dairy', name: { en: 'Dairy', es: 'Lácteos' }, position: 1 }

function line(id: string, productId: string | undefined, en: string, quantity: number, extra: Partial<DriveLine> = {}): DriveLine {
  return { id, ...(productId ? { productId } : {}), name: { en, es: `${en} (es)` }, unit: { en: 'Case', es: 'Caja' }, quantity, ...extra }
}

function stop(reference: string, name: string, lines: DriveLine[], extra: Partial<DriveStop> = {}): DriveStop {
  return {
    reference,
    location: { id: `loc-${reference}`, name, clientName: 'Client', address: [] },
    sentAt: `2026-11-26T1${reference.slice(-1)}:00:00Z`,
    status: 'confirmed',
    invoiced: true,
    lines,
    ...extra,
  }
}

describe('the stops', () => {
  it('are driven by the time asked for, then as they came in; any time comes last', () => {
    const stops = [
      stop('1003', 'Any time', []),
      stop('1002', 'Afternoon', [], { deliveryTime: { kind: 'period', period: 'afternoon', from: '12:00', to: '17:00' } }),
      stop('1001', 'At 9', [], { deliveryTime: { kind: 'exact', at: '09:00' } }),
      stop('1004', 'Also any time', []),
    ]
    expect(stopsInOrder(stops).map((s) => s.location.name)).toEqual(['At 9', 'Afternoon', 'Any time', 'Also any time'])
  })
})

describe('loading by product', () => {
  const stops = [
    stop('1001', 'Main kitchen', [
      line('a1', 'tomato', 'Tomatoes', 2000, { category: produce }),
      line('a2', 'milk', 'Milk', 1000, { category: dairy }),
      line('a3', undefined, 'Saffron', 1000),
    ]),
    stop('1002', 'Cafeteria', [line('b1', 'tomato', 'Tomatoes', 3000, { category: produce }), line('b2', 'apple', 'Apples', 0, { category: produce })], {
      deliveryTime: { kind: 'exact', at: '08:00' },
    }),
    stop('1003', 'Already done', [line('c1', 'tomato', 'Tomatoes', 9000, { category: produce })], { status: 'delivered' }),
  ]

  it('sums each product over the stops still to go, by category, requests last', () => {
    const groups = pickByProduct(stops, 'en')
    expect(groups.map((group) => group.key)).toEqual(['cat-produce', 'cat-dairy', 'requests'])
    const [tomatoes] = groups[0]?.products ?? []
    expect(tomatoes?.total).toBe(5000)
    expect(tomatoes?.split.map((part) => part.locationName)).toEqual(['Cafeteria', 'Main kitchen'])
    expect(groups[0]?.products.map((product) => product.name.en)).toEqual(['Tomatoes'])
  })

  it('counts a product loaded only when every line of it is, as it is now', () => {
    const loaded = stops.map((s) => ({ ...s, lines: s.lines.map((l) => (l.id === 'a1' ? { ...l, loaded: 2000 } : l)) }))
    expect(pickByProduct(loaded, 'en')[0]?.products[0]?.loaded).toBe(false)
    const both = loaded.map((s) => ({ ...s, lines: s.lines.map((l) => (l.id === 'b1' ? { ...l, loaded: 3000 } : l)) }))
    expect(pickByProduct(both, 'en')[0]?.products[0]).toMatchObject({ loaded: true, changed: false })
    expect(loadProgress(pickByProduct(both, 'en'))).toEqual({ loaded: 1, total: 3 })
  })

  it('takes a line the office changed after loading off the truck, and says so', () => {
    const changed = stops.map((s) => ({ ...s, lines: s.lines.map((l) => (l.id === 'a1' ? { ...l, loaded: 1000 } : l.id === 'b1' ? { ...l, loaded: 3000 } : l)) }))
    expect(pickByProduct(changed, 'en')[0]?.products[0]).toMatchObject({ loaded: false, changed: true })
  })

  it('sorts names in the person\'s language', () => {
    const named = [stop('1001', 'K', [line('x', 'p1', 'Zucchini', 1000, { category: produce, name: { en: 'Zucchini', es: 'Calabacín' } }), line('y', 'p2', 'Avocado', 1000, { category: produce, name: { en: 'Avocado', es: 'Aguacate' } })])]
    expect(pickByProduct(named, 'es')[0]?.products.map((p) => p.name.es)).toEqual(['Aguacate', 'Calabacín'])
  })
})

describe('loading by stop', () => {
  it('lists the last stop first and leaves out delivered stops and empty lines', () => {
    const stops = [
      stop('1001', 'First', [line('a', 'p', 'Tomatoes', 1000)], { deliveryTime: { kind: 'exact', at: '08:00' } }),
      stop('1002', 'Second', [line('b', 'p', 'Tomatoes', 1000, { loaded: 1000 }), line('c', 'q', 'Milk', 0)], { deliveryTime: { kind: 'exact', at: '10:00' } }),
      stop('1003', 'Done', [line('d', 'p', 'Tomatoes', 1000)], { status: 'delivered' }),
    ]
    const byStop = pickByStop(stops)
    expect(byStop.map(({ stop: s }) => s.location.name)).toEqual(['Second', 'First'])
    expect(byStop[0]?.lines.map((l) => [l.id, l.done])).toEqual([['b', true]])
  })
})
