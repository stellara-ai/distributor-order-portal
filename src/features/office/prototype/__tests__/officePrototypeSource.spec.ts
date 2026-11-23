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
    const first = office.confirmOrder('1048', 1)
    await vi.runAllTimersAsync()
    expect((await first).status).toBe('confirmed')
    const again = office.confirmOrder('1048', 1)
    await vi.runAllTimersAsync()
    expect((await again).status).toBe('confirmed')
  })

  it('undoes a confirmation: the order is sent again, and undoing twice changes nothing', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const confirming = office.confirmOrder('1048', 1)
    await vi.runAllTimersAsync()
    await confirming
    const undoing = office.undoConfirm('1048')
    await vi.runAllTimersAsync()
    expect((await undoing).status).toBe('sent')
    const again = office.undoConfirm('1048')
    await vi.runAllTimersAsync()
    expect((await again).status).toBe('sent')
    const listing = office.listOrders()
    await vi.runAllTimersAsync()
    expect((await listing).find((order) => order.reference === '1048')?.status).toBe('sent')
  })

  it('undoes an order confirmed before this device saw it', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const undoing = office.undoConfirm('1040')
    await vi.runAllTimersAsync()
    expect((await undoing).status).toBe('sent')
    const listing = office.listOrders()
    await vi.runAllTimersAsync()
    expect((await listing).find((order) => order.reference === '1040')?.status).toBe('sent')
  })

  it('shows an order a chef sends, and the chef sees the confirmation', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-23T15:00:00Z') })
    const storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
    const chef = createPrototypeSource('demo', { failFirstSend: false, ...online })
    const office = createOfficePrototypeSource('demo', online, storage)

    const sending = chef.submitOrder({
      submitKey: 'key-1',
      locationId: 'demo-main',
      deliveryDate: '2026-12-01',
      deliveryTime: null,
      note: '',
      lines: [{ productId: 'milk', quantity: 3000 }],
      requests: [],
    })
    await vi.runAllTimersAsync()
    const sent = await sending

    const listing = office.listOrders()
    await vi.runAllTimersAsync()
    expect((await listing).find((order) => order.reference === sent.reference)?.status).toBe('sent')

    const confirming = office.confirmOrder(sent.reference, 1)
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
  it('changes a line through the shared rules, and the chef sees what they ordered beside the change', async () => {
    vi.useFakeTimers()
    const storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
    const office = createOfficePrototypeSource('demo', online, storage)
    const editing = office.editLine('1050', 1, { target: { kind: 'product', productId: 'milk' }, quantity: 20_000 })
    await vi.runAllTimersAsync()
    expect((await editing).lines.find((line) => line.productId === 'milk')).toMatchObject({
      quantity: 20_000,
      change: { originalQuantity: 24_000 },
    })

    const chef = createPrototypeSource('demo', { ...online, failFirstSend: false })
    const reading = chef.getHistory('demo-main')
    await vi.runAllTimersAsync()
    const order = (await reading).find((item) => item.reference === '1050')
    expect(order?.lines.find((line) => line.productId === 'milk')?.change?.originalQuantity).toBe(24_000)
  })

  it('refuses a removal without a reason', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const removing = office.editLine('1050', 1, { target: { kind: 'product', productId: 'milk' }, quantity: 0 })
    const settled = removing.catch((error: unknown) => error)
    await vi.runAllTimersAsync()
    expect(await settled).toBeInstanceOf(Error)
  })

  it('saves a price as the client’s when asked, so that client’s catalog has it from then on', async () => {
    vi.useFakeTimers()
    const storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
    const office = createOfficePrototypeSource('demo', online, storage)
    const pricing = office.editLine('1047', 1, {
      target: { kind: 'product', productId: 'coffee' },
      quantity: 2_000,
      unitPrice: 6_450,
      savePriceForClient: true,
    })
    await vi.runAllTimersAsync()
    expect((await pricing).lines.find((line) => line.productId === 'coffee')?.unitPrice).toBe(6_450)

    const chef = createPrototypeSource('demo', { ...online, failFirstSend: false })
    const catalog = chef.getCatalog('demo-main')
    await vi.runAllTimersAsync()
    expect((await catalog).products.find((product) => product.id === 'coffee')?.unitPrice).toBe(6_450)
  })
})
