import { afterEach, describe, expect, it, vi } from 'vitest'

import { createPrototypeSource } from '@/features/ordering/prototype/prototypeSource'
import { createOfficePrototypeSource } from '../officePrototypeSource'

function memoryStorage() {
  const items = new Map<string, string>()
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
}

const online = { isOffline: () => false }

describe('the office prototype source', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('lists orders from every location the business delivers to, each with its location and client', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const listing = office.listOrders()
    await vi.runAllTimersAsync()
    const orders = await listing
    const clients = new Set(orders.map((order) => order.location.clientName))
    expect(clients.size).toBeGreaterThan(1)
    expect(orders.every((order) => order.location.id === order.locationId)).toBe(true)
    expect(orders.some((order) => order.status === 'sent')).toBe(true)
  })

  it('confirms an order once; confirming again returns it unchanged', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const first = office.confirmOrder('1048')
    await vi.runAllTimersAsync()
    expect((await first).status).toBe('confirmed')
    const again = office.confirmOrder('1048')
    await vi.runAllTimersAsync()
    expect((await again).status).toBe('confirmed')
  })

  it('shows an order a chef sends, and the chef sees the confirmation', async () => {
    vi.useFakeTimers()
    const storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
    const chef = createPrototypeSource('demo', { failFirstSend: false, ...online })
    const office = createOfficePrototypeSource('demo', online, storage)

    const sending = chef.submitOrder({
      submitKey: 'key-1',
      locationId: 'demo-main',
      deliveryDate: '2026-12-01',
      note: '',
      lines: [{ productId: 'milk', quantity: 3000 }],
      requests: [],
    })
    await vi.runAllTimersAsync()
    const sent = await sending

    const listing = office.listOrders()
    await vi.runAllTimersAsync()
    expect((await listing).find((order) => order.reference === sent.reference)?.status).toBe('sent')

    const confirming = office.confirmOrder(sent.reference)
    await vi.runAllTimersAsync()
    await confirming

    const history = chef.getHistory('demo-main')
    await vi.runAllTimersAsync()
    expect((await history).find((order) => order.reference === sent.reference)?.status).toBe('confirmed')
  })

  it('fails like a lost connection when the prototype is set offline', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', { isOffline: () => true }, memoryStorage())
    const outcome = office.listOrders().then(
      () => 'loaded',
      (error: Error) => error.message,
    )
    await vi.runAllTimersAsync()
    expect(await outcome).toMatch('no connection')
  })
})
