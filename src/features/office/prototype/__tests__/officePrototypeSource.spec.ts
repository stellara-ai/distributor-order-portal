import { afterEach, describe, expect, it, vi } from 'vitest'

import { StaleOrderError } from '@core/chefChanges'
import { UndoExpiredError } from '@core/orderStatus'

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

  it('counts an order as invoiced only once its invoice can be issued: one still without a price is not, so its line opens', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const listing = office.listOrders()
    await vi.runAllTimersAsync()
    const orders = await listing
    const unpriced = (order: (typeof orders)[number]) => [...order.lines, ...order.requests].some((line) => line.quantity > 0 && (line.unitPrice ?? null) === null)
    const waiting = orders.filter((order) => (order.status === 'confirmed' || order.status === 'delivered') && unpriced(order))
    expect(waiting.length).toBeGreaterThan(0)
    expect(waiting.every((order) => !order.invoiced)).toBe(true)
    expect(orders.some((order) => order.invoiced)).toBe(true)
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

  it('moves a late order to another day, which the chef sees, and refuses one seen before a change', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-24T15:00:00Z') })
    const storage = memoryStorage()
    const office = createOfficePrototypeSource('demo', online, storage)
    const moving = office.moveDelivery('1042', 1, '2026-11-25')
    await vi.runAllTimersAsync()
    expect(await moving).toMatchObject({ deliveryDate: '2026-11-25', moved: { from: '2026-11-23' }, revision: 2 })
    const listing = createOfficePrototypeSource('demo', online, storage).listOrders()
    await vi.runAllTimersAsync()
    expect((await listing).find((order) => order.reference === '1042')).toMatchObject({ deliveryDate: '2026-11-25', moved: { from: '2026-11-23' } })
    const [stale] = await Promise.all([office.moveDelivery('1042', 1, '2026-11-26').catch((error: unknown) => error), vi.runAllTimersAsync()])
    expect(stale).toBeInstanceOf(StaleOrderError)
  })

  it('undoes one the office changed after confirming it, and refuses once two minutes have passed', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    await Promise.all([office.confirmOrder('1048', 1), vi.runAllTimersAsync()])
    await Promise.all([office.editLine('1048', 1, { target: { kind: 'product', productId: 'milk' }, quantity: 3000 }), vi.runAllTimersAsync()])
    const [undone] = await Promise.all([office.undoConfirm('1048'), vi.runAllTimersAsync()])
    expect(undone.status).toBe('sent')
    const [orders] = await Promise.all([office.listOrders(), vi.runAllTimersAsync()])
    const again = orders.find((order) => order.reference === '1048')
    expect(again?.status).toBe('sent')
    expect(again?.confirmedAt).toBeUndefined()

    await Promise.all([office.confirmOrder('1050', 1), vi.runAllTimersAsync()])
    vi.setSystemTime(Date.now() + 121_000)
    const [late] = await Promise.all([office.undoConfirm('1050').catch((error: unknown) => error), vi.runAllTimersAsync()])
    expect(late).toBeInstanceOf(UndoExpiredError)
  })

  it('refuses to undo an order confirmed before this device saw it', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const [error] = await Promise.all([office.undoConfirm('1040').catch((cause: unknown) => cause), vi.runAllTimersAsync()])
    expect(error).toBeInstanceOf(UndoExpiredError)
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

  async function done<T>(work: Promise<T>): Promise<T> {
    // A refusal is the answer some tests want: it is read below, not left unhandled.
    work.catch(() => undefined)
    await vi.runAllTimersAsync()
    return work
  }

  it('prices a delivered order’s line that had none, and changes nothing else on it', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const coffee = { target: { kind: 'product' as const, productId: 'coffee' } }
    await expect(done(office.editLine('1019', 1, { ...coffee, quantity: 1000, unitPrice: 6450 }))).rejects.toThrow('cannot be changed')
    const priced = await done(office.editLine('1019', 1, { ...coffee, quantity: 2000, unitPrice: 6450 }))
    expect(priced.lines.find((line) => line.productId === 'coffee')).toMatchObject({ quantity: 2000, unitPrice: 6450 })
    expect(priced.status).toBe('delivered')
    await expect(done(office.addLine('1019', 2, { product: { kind: 'new', name: 'Cream' }, quantity: 1000 }))).rejects.toThrow('cannot be changed')
  })

  it('refuses to confirm an order with no price at all', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const line = { target: { kind: 'product' as const, productId: 'milk' }, quantity: 0, reason: 'outOfStock' as const }
    let order = (await done(office.listOrders())).find((item) => item.reference === '1048')
    for (const productId of order?.lines.map((item) => item.productId) ?? []) {
      order = await done(office.editLine('1048', order?.revision ?? 0, { ...line, target: { kind: 'product', productId } }))
    }
    await expect(done(office.confirmOrder('1048', order?.revision ?? 0))).rejects.toThrow('No line of this order has a price.')
  })

  it('sends a product instead of another at the client’s price, and takes it off again', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const added = await done(
      office.addLine('1048', 1, { product: { kind: 'catalog', productId: 'butter' }, quantity: 2000, unitPrice: undefined, substitutes: { kind: 'product', productId: 'milk' } }),
    )
    expect(added.revision).toBe(2)
    expect(added.lines.find((line) => line.productId === 'milk')).toMatchObject({ quantity: 0, change: { reason: 'substitution' } })
    expect(added.lines.find((line) => line.productId === 'butter')).toMatchObject({ unitPrice: 9840, quantity: 2000, added: { substitutes: 'milk' } })
    const without = await done(office.editLine('1048', 2, { target: { kind: 'product', productId: 'butter' }, quantity: 0 }))
    expect(without.lines.some((line) => line.productId === 'butter')).toBe(false)
  })

  it('adds a product written in, and keeps a price the business has', async () => {
    vi.useFakeTimers()
    const office = createOfficePrototypeSource('demo', online, memoryStorage())
    const added = await done(office.addLine('1048', 1, { product: { kind: 'new', name: 'Oat cream' }, quantity: 1000, unitPrice: 700 }))
    expect(added.requests.at(-1)).toMatchObject({ text: 'Oat cream', quantity: 1000, unitPrice: 700, added: {} })
    await expect(done(office.addLine('1048', 2, { product: { kind: 'catalog', productId: 'butter' }, quantity: 1000, unitPrice: 1 }))).rejects.toThrow('already has')
    await expect(done(office.addLine('1048', 1, { product: { kind: 'new', name: 'Late' }, quantity: 1000 }))).rejects.toThrow('changed since')
  })

  it('answers the chef’s cancel request, and cannot confirm meanwhile', async () => {
    vi.useFakeTimers()
    const storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
    const office = createOfficePrototypeSource('demo', online, storage)
    const chef = createPrototypeSource('demo', { failFirstSend: false, isOffline: () => false })
    const ask = { locationId: 'demo-main', reference: '1050' }
    const asked = await done(chef.askToCancel({ ...ask, cancel: true }))
    expect(asked.cancelRequest).toMatchObject({ by: 'María López' })
    await expect(done(office.confirmOrder('1050', asked.revision))).rejects.toThrow('asked to cancel')
    await expect(done(office.editLine('1050', asked.revision, { target: { kind: 'product', productId: 'milk' }, quantity: 1000 }))).rejects.toThrow('cannot be changed')
    await expect(done(office.addLine('1050', asked.revision, { product: { kind: 'new', name: 'Cream' }, quantity: 1000 }))).rejects.toThrow('cannot be changed')
    await expect(done(office.answerCancel('1050', 1, true))).rejects.toThrow('changed since')
    const canceled = await done(office.answerCancel('1050', asked.revision, true))
    expect(canceled.status).toBe('canceled')
    expect((await done(chef.getHistory('demo-main'))).find((order) => order.reference === '1050')?.status).toBe('canceled')
    await expect(done(chef.askToCancel({ ...ask, cancel: false }))).rejects.toThrow('canceled')
  })
})
