import { describe, expect, it } from 'vitest'

import type { PastOrder } from '@/features/ordering/model'
import { datasetIds } from '../fixtures'
import { createOrderBook } from '../orderBook'

function memoryStorage() {
  const items = new Map<string, string>()
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
}

const today = '2026-11-20'

function newOrder(reference: string, locationId = 'demo-main'): PastOrder {
  return {
    reference,
    locationId,
    placedBy: { name: 'Ana Ruiz', email: 'ana@example.com' },
    sentAt: '2026-11-20T15:00:00Z',
    deliveryDate: '2026-11-21',
    status: 'sent',
    revision: 1,
    note: '',
    requests: [],
    lines: [{ productId: 'milk', name: { en: 'Whole milk', es: 'Leche entera' }, unit: { en: 'Gallon', es: 'Galón' }, unitPrice: 419, quantity: 2000 }],
  }
}

describe('the prototype order book shared by the chef and office screens', () => {
  it('shows an order a chef sent to the office, and keeps it after a reload', () => {
    const storage = memoryStorage()
    const book = createOrderBook('demo', today, storage)
    const reference = book.nextReference()
    book.add(newOrder(reference), 'key-1')
    const reloaded = createOrderBook('demo', today, storage)
    expect(reloaded.allOrders().map((order) => order.reference)).toContain(reference)
    expect(reloaded.ordersFor('demo-main')[0]).toMatchObject({ reference, status: 'sent' })
  })

  it('numbers new orders after every existing one', () => {
    const book = createOrderBook('demo', today, memoryStorage())
    const highest = Math.max(...book.allOrders().map((order) => Number(order.reference)))
    expect(Number(book.nextReference())).toBe(highest + 1)
  })

  it('finds the order already made for a submit key, so a retry is the same order', () => {
    const book = createOrderBook('demo', today, memoryStorage())
    const reference = book.nextReference()
    book.add(newOrder(reference), 'key-1')
    expect(book.findBySubmitKey('key-1')?.reference).toBe(reference)
    expect(book.findBySubmitKey('key-2')).toBeUndefined()
  })

  it('confirms an order once; confirming again changes nothing', () => {
    const storage = memoryStorage()
    const book = createOrderBook('demo', today, storage)
    const reference = book.nextReference()
    book.add(newOrder(reference), 'key-1')
    expect(book.confirm(reference)).toMatchObject({ changed: true, order: { status: 'confirmed' } })
    expect(book.confirm(reference)).toMatchObject({ changed: false, order: { status: 'confirmed' } })
    expect(createOrderBook('demo', today, storage).ordersFor('demo-main')[0]?.status).toBe('confirmed')
  })

  it('keeps each data set separate', () => {
    const storage = memoryStorage()
    const demo = createOrderBook('demo', today, storage)
    demo.add(newOrder(demo.nextReference()), 'key-1')
    expect(createOrderBook('one', today, storage).findBySubmitKey('key-1')).toBeUndefined()
  })

  it('refuses to confirm an order that does not exist', () => {
    const book = createOrderBook('demo', today, memoryStorage())
    expect(() => book.confirm('no-such-order')).toThrow()
  })
})

describe('the invented data', () => {
  it('gives every order its own number, in every data set', () => {
    for (const id of datasetIds) {
      const references = createOrderBook(id, today, memoryStorage()).allOrders().map((order) => order.reference)
      const repeated = references.filter((reference, index) => references.indexOf(reference) !== index)
      expect({ dataset: id, repeated }).toEqual({ dataset: id, repeated: [] })
    }
  })
})
