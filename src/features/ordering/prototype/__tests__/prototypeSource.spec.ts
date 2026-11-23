import { afterEach, describe, expect, it, vi } from 'vitest'

import { StaleOrderError } from '@core/chefChanges'
import { noDeliveryTimes } from '@core/delivery'
import { OrderStatusError } from '@core/orderStatus'

import { createOfficePrototypeSource } from '@/features/office/prototype/officePrototypeSource'
import type { OrderChange, OrderSubmission, PastOrder } from '../../model'
import { createPrototypeSource } from '../prototypeSource'

function memoryStorage() {
  const items = new Map<string, string>()
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
}

const submission: OrderSubmission = {
  submitKey: 'key-1',
  locationId: 'demo-main',
  deliveryDate: '2026-12-01',
  deliveryTime: null,
  note: '',
  lines: [{ productId: 'milk', quantity: 1000 }],
  requests: [],
}

// The prototype checks the delivery day against today.
function useFakeClock() {
  vi.useFakeTimers({ now: new Date('2026-11-23T15:00:00Z') })
}

/** Runs one call to the end, moving the prototype's pretend network delay along. */
async function settle<T>(call: Promise<T>): Promise<T | Error> {
  const outcome = call.catch((error: Error) => error)
  await vi.runAllTimersAsync()
  return outcome
}

describe('whether a send reached the office', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('finds nothing for an order that was never sent', async () => {
    useFakeClock()
    vi.stubGlobal('localStorage', memoryStorage())
    const chef = createPrototypeSource('demo', { failFirstSend: false, isOffline: () => false })
    expect(await settle(chef.findSubmitted('key-1'))).toBeNull()
  })

  it('finds the order when the send arrived but its answer was lost', async () => {
    useFakeClock()
    vi.stubGlobal('localStorage', memoryStorage())
    const chef = createPrototypeSource('demo', { failFirstSend: true, isOffline: () => false })
    expect(await settle(chef.submitOrder(submission))).toBeInstanceOf(Error)
    const found = await settle(chef.findSubmitted('key-1'))
    expect(found).toMatchObject({ locationId: 'demo-main', status: 'sent' })
  })

  it('finds nothing when the send never left the phone', async () => {
    useFakeClock()
    vi.stubGlobal('localStorage', memoryStorage())
    let offline = true
    const chef = createPrototypeSource('demo', { failFirstSend: false, isOffline: () => offline })
    expect(await settle(chef.submitOrder(submission))).toBeInstanceOf(Error)
    offline = false
    expect(await settle(chef.findSubmitted('key-1'))).toBeNull()
  })
})

describe('the day and time an order asks for', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  function open() {
    useFakeClock()
    const storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
    return {
      chef: createPrototypeSource('demo', { failFirstSend: false, isOffline: () => false }),
      office: createOfficePrototypeSource('demo', { isOffline: () => false }, storage),
    }
  }

  it('keeps the hours a time of day had, after the office changes them', async () => {
    const { chef, office } = open()
    const sent = await settle(chef.submitOrder({ ...submission, deliveryTime: { kind: 'period', period: 'morning' } }))
    expect(sent).toMatchObject({ deliveryTime: { kind: 'period', period: 'morning', from: '06:00', to: '12:00' } })

    await settle(office.saveDeliveryTimes({ ...noDeliveryTimes, periods: { ...noDeliveryTimes.periods, morning: { offered: true, from: '08:00', to: '10:00' } } }))
    const orders = await settle(office.listOrders())
    expect(orders).toContainEqual(expect.objectContaining({ deliveryTime: { kind: 'period', period: 'morning', from: '06:00', to: '12:00' } }))
  })

  it('shows the chef what the office saves', async () => {
    const { chef, office } = open()
    await settle(office.saveDeliveryTimes(noDeliveryTimes))
    expect(await settle(chef.getSession())).toMatchObject({ deliveryTimes: noDeliveryTimes })
  })

  it('refuses a time the office no longer offers, and makes no order', async () => {
    const { chef, office } = open()
    await settle(office.saveDeliveryTimes(noDeliveryTimes))
    expect(await settle(chef.submitOrder({ ...submission, deliveryTime: { kind: 'exact', at: '09:30' } }))).toBeInstanceOf(Error)
    expect(await settle(chef.findSubmitted('key-1'))).toBeNull()
  })

  it('refuses a day that has passed', async () => {
    const { chef } = open()
    expect(await settle(chef.submitOrder({ ...submission, deliveryDate: '2026-11-23' }))).toBeInstanceOf(Error)
  })

  it('refuses a setting that ends before it starts, and keeps the old one', async () => {
    const { chef, office } = open()
    const before = await settle(chef.getSession())
    const broken = { ...noDeliveryTimes, exact: { offered: true, from: '18:00', to: '06:00' } }
    expect(await settle(office.saveDeliveryTimes(broken))).toBeInstanceOf(Error)
    expect(await settle(chef.getSession())).toEqual(before)
  })
})

describe('changing a sent order', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  async function sentOrder(options: { failFirstSend?: boolean } = {}) {
    useFakeClock()
    vi.stubGlobal('localStorage', memoryStorage())
    const chef = createPrototypeSource('demo', { failFirstSend: options.failFirstSend ?? false, isOffline: () => false })
    const office = createOfficePrototypeSource('demo', { isOffline: () => false })
    await settle(chef.submitOrder(submission))
    const sent = (await settle(chef.findSubmitted('key-1'))) as PastOrder
    const change: OrderChange = { ...submission, submitKey: 'key-2', reference: sent.reference, revision: 1, lines: [{ productId: 'milk', quantity: 3000 }], note: 'Back door' }
    return { chef, office, sent, change }
  }

  it('reaches the office as the same order, with what it was before', async () => {
    const { chef, office, sent, change } = await sentOrder()
    expect(await settle(chef.changeOrder(change))).toMatchObject({ reference: sent.reference, revision: 2, note: 'Back door' })
    const seen = ((await settle(office.listOrders())) as PastOrder[]).filter((order) => order.reference === sent.reference)
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ lines: [{ quantity: 3000 }], chefChange: { before: { note: '', lines: [{ quantity: 1000 }] } } })
  })

  it('is made once, however often it is sent', async () => {
    const { chef, change } = await sentOrder({ failFirstSend: true })
    expect(await settle(chef.changeOrder(change))).toBeInstanceOf(Error)
    expect(await settle(chef.findSubmitted('key-2'))).toMatchObject({ revision: 2 })
    expect(await settle(chef.changeOrder(change))).toMatchObject({ revision: 2 })
  })

  it('is refused once the office confirmed the order, and allowed again if the office undoes it', async () => {
    const { chef, office, sent, change } = await sentOrder()
    await settle(office.confirmOrder(sent.reference, 1))
    expect(await settle(chef.changeOrder(change))).toBeInstanceOf(OrderStatusError)
    expect(await settle(chef.findSubmitted('key-2'))).toBeNull()
    await settle(office.undoConfirm(sent.reference))
    expect(await settle(chef.changeOrder(change))).toMatchObject({ revision: 2 })
  })

  it('is refused when made from an order the office has changed since', async () => {
    const { chef, office, sent, change } = await sentOrder()
    await settle(office.editLine(sent.reference, 1, { target: { kind: 'product', productId: 'milk' }, quantity: 500 }))
    expect(await settle(chef.changeOrder(change))).toBeInstanceOf(StaleOrderError)
  })

  it('is never confirmed or edited over unseen', async () => {
    const { chef, office, sent, change } = await sentOrder()
    await settle(chef.changeOrder(change))
    expect(await settle(office.confirmOrder(sent.reference, 1))).toBeInstanceOf(StaleOrderError)
    expect(await settle(office.editLine(sent.reference, 1, { target: { kind: 'product', productId: 'milk' }, quantity: 500 }))).toBeInstanceOf(StaleOrderError)
    expect(await settle(office.confirmOrder(sent.reference, 2))).toMatchObject({ status: 'confirmed' })
    // Confirming again is harmless, whichever version it names.
    expect(await settle(office.confirmOrder(sent.reference, 1))).toMatchObject({ status: 'confirmed' })
  })

  it('may keep the day and time it has, but takes no other the business does not offer', async () => {
    const { chef, change } = await sentOrder()
    vi.setSystemTime(new Date('2026-12-01T15:00:00Z'))
    expect(await settle(chef.changeOrder({ ...change, deliveryDate: '2026-11-30' }))).toBeInstanceOf(Error)
    expect(await settle(chef.changeOrder(change))).toMatchObject({ deliveryDate: '2026-12-01' })
  })

  it('belongs to its own location', async () => {
    const { chef, change } = await sentOrder()
    expect(await settle(chef.changeOrder({ ...change, locationId: 'demo-cafe' }))).toBeInstanceOf(Error)
  })
})
