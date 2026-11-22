import { afterEach, describe, expect, it, vi } from 'vitest'

import type { OrderSubmission } from '../../model'
import { createPrototypeSource } from '../prototypeSource'

function memoryStorage() {
  const items = new Map<string, string>()
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
}

const submission: OrderSubmission = {
  submitKey: 'key-1',
  locationId: 'demo-main',
  deliveryDate: '2026-12-01',
  note: '',
  lines: [{ productId: 'milk', quantity: 1000 }],
  requests: [],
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
    vi.useFakeTimers()
    vi.stubGlobal('localStorage', memoryStorage())
    const chef = createPrototypeSource('demo', { failFirstSend: false, isOffline: () => false })
    expect(await settle(chef.findSubmitted('key-1'))).toBeNull()
  })

  it('finds the order when the send arrived but its answer was lost', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('localStorage', memoryStorage())
    const chef = createPrototypeSource('demo', { failFirstSend: true, isOffline: () => false })
    expect(await settle(chef.submitOrder(submission))).toBeInstanceOf(Error)
    const found = await settle(chef.findSubmitted('key-1'))
    expect(found).toMatchObject({ locationId: 'demo-main', status: 'sent' })
  })

  it('finds nothing when the send never left the phone', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('localStorage', memoryStorage())
    let offline = true
    const chef = createPrototypeSource('demo', { failFirstSend: false, isOffline: () => offline })
    expect(await settle(chef.submitOrder(submission))).toBeInstanceOf(Error)
    offline = false
    expect(await settle(chef.findSubmitted('key-1'))).toBeNull()
  })
})
