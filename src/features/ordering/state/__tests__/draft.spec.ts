import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useDraftStore } from '../draft'

describe('the order being prepared', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.unstubAllGlobals())

  it('keeps one submit key while the order is edited, so every retry is the same order', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 30000)
    const key = drafts.draftFor('kitchen').submitKey
    expect(key).not.toBe('')
    expect(drafts.draftFor('kitchen').submitKey).toBe(key)
    drafts.setQuantity('kitchen', 'milk', 35000)
    drafts.addRequest('kitchen', 'Hass avocados')
    expect(drafts.draftFor('kitchen').submitKey).toBe(key)
  })

  it('starts a new order, with a new submit key, once the office has the last one', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 30000)
    const key = drafts.draftFor('kitchen').submitKey
    drafts.clear('kitchen')
    expect(drafts.draftFor('kitchen').quantities).toEqual({})
    expect(drafts.draftFor('kitchen').submitKey).not.toBe(key)
  })

  it('locks the order while a send is unresolved, so a retry sends exactly what was sent', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 1000)
    drafts.markSending('kitchen')
    expect(drafts.draftFor('kitchen').sending).toBe(true)
    drafts.setQuantity('kitchen', 'milk', 3000)
    drafts.addRequest('kitchen', 'Saffron')
    drafts.setNote('kitchen', 'Back door')
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 1000 })
    expect(drafts.draftFor('kitchen').requests).toEqual([])
    expect(drafts.draftFor('kitchen').note).toBe('')
  })

  it('keeps the delivery time when the day changes, and starts the next order on any time', () => {
    const drafts = useDraftStore()
    drafts.setDeliveryTime('kitchen', { kind: 'exact', at: '09:30' })
    drafts.setDeliveryDate('kitchen', '2026-12-01')
    expect(drafts.draftFor('kitchen').deliveryTime).toEqual({ kind: 'exact', at: '09:30' })
    drafts.markSending('kitchen')
    drafts.setDeliveryTime('kitchen', null)
    expect(drafts.draftFor('kitchen').deliveryTime).toEqual({ kind: 'exact', at: '09:30' })
    drafts.clear('kitchen')
    expect(drafts.draftFor('kitchen').deliveryTime).toBeNull()
  })

  it('reads an order saved before delivery times existed as any time', () => {
    const saved = { kitchen: { quantities: { milk: 1000 }, requests: [], deliveryDate: null, note: '', submitKey: 'key' } }
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved), setItem: () => undefined })
    const drafts = useDraftStore()
    expect(drafts.draftFor('kitchen')).toMatchObject({ quantities: { milk: 1000 }, deliveryTime: null })
  })

  it('unlocks the same order, with the same submit key, once it is known not to have arrived', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 1000)
    const key = drafts.draftFor('kitchen').submitKey
    drafts.markSending('kitchen')
    drafts.unlock('kitchen')
    expect(drafts.draftFor('kitchen').sending).toBe(false)
    drafts.setQuantity('kitchen', 'milk', 3000)
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 3000 })
    expect(drafts.draftFor('kitchen').submitKey).toBe(key)
  })

  it('remembers a send still being checked after the app is closed', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
    useDraftStore().setQuantity('kitchen', 'milk', 1000)
    useDraftStore().markSending('kitchen')
    setActivePinia(createPinia())
    expect(useDraftStore().draftFor('kitchen').sending).toBe(true)
  })

  it('has no submit key before anything is added', () => {
    const drafts = useDraftStore()
    expect(drafts.draftFor('kitchen').submitKey).toBe('')
    expect(drafts.draftFor('kitchen').submitKey).toBe('')
  })

  it('removes a product set to zero', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 2000)
    drafts.setQuantity('kitchen', 'milk', 0)
    expect(drafts.draftFor('kitchen').quantities).toEqual({})
  })

  it('keeps each location its own order', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 2000)
    drafts.setQuantity('cafeteria', 'eggs', 1000)
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 2000 })
    expect(drafts.draftFor('cafeteria').quantities).toEqual({ eggs: 1000 })
  })

  it('trims a request and keeps it at zero while its quantity is being typed', () => {
    const drafts = useDraftStore()
    const request = drafts.addRequest('kitchen', '  Hass avocados ')
    expect(drafts.draftFor('kitchen').requests).toEqual([{ id: request.id, text: 'Hass avocados', quantity: 1000 }])
    drafts.setRequestQuantity('kitchen', request.id, 0)
    expect(drafts.draftFor('kitchen').requests).toEqual([{ id: request.id, text: 'Hass avocados', quantity: 0 }])
  })

  it('removes a request', () => {
    const drafts = useDraftStore()
    const request = drafts.addRequest('kitchen', 'Hass avocados')
    drafts.removeRequest('kitchen', request.id)
    expect(drafts.draftFor('kitchen').requests).toEqual([])
  })

  it('says so when the device cannot save the order', () => {
    // A phone in private browsing, or with storage full, refuses the write.
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      },
    })
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 1000)
    expect(drafts.saved).toBe(false)
  })
})

describe('the same order open in two tabs', () => {
  /** One device's storage, and a way for one tab to hear that another wrote to it. */
  function device() {
    const items = new Map<string, string>()
    const listeners = new Map<string, ((event: { key?: string | null }) => void)[]>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) })
    vi.stubGlobal('addEventListener', (type: string, listener: () => void) => listeners.set(type, [...(listeners.get(type) ?? []), listener]))
    vi.stubGlobal('removeEventListener', () => undefined)
    const fire = (type: string) => listeners.get(type)?.forEach((listener) => listener({ key: 'order-portal.drafts.v1' }))
    return { storageEvent: () => fire('storage'), focus: () => fire('focus') }
  }
  const tab = () => useDraftStore(createPinia())

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('keeps what both tabs added, even when one never heard of the other', () => {
    device()
    const first = tab()
    const second = tab()
    first.setQuantity('kitchen', 'milk', 3000)
    second.setQuantity('kitchen', 'eggs', 1000)
    expect(second.draftFor('kitchen').quantities).toEqual({ milk: 3000, eggs: 1000 })
    expect(tab().draftFor('kitchen').quantities).toEqual({ milk: 3000, eggs: 1000 })
  })

  it('shows a change made in the other tab', () => {
    const { storageEvent } = device()
    const first = tab()
    const second = tab()
    second.setQuantity('kitchen', 'eggs', 1000)
    storageEvent()
    expect(first.draftFor('kitchen').quantities).toEqual({ eggs: 1000 })
  })

  it('catches up when the person comes back to a tab that slept', () => {
    const { focus } = device()
    const first = tab()
    tab().setQuantity('kitchen', 'eggs', 1000)
    focus()
    expect(first.draftFor('kitchen').quantities).toEqual({ eggs: 1000 })
  })

  it('does not change an order the other tab has sent and is waiting on', () => {
    device()
    const first = tab()
    const second = tab()
    first.setQuantity('kitchen', 'milk', 3000)
    first.markSending('kitchen')
    second.setQuantity('kitchen', 'eggs', 1000)
    expect(second.draftFor('kitchen').quantities).toEqual({ milk: 3000 })
  })

  it('leaves the other tab to settle its own send, and takes over only if that tab goes quiet', () => {
    const { storageEvent } = device()
    const first = tab()
    const second = tab()
    first.setQuantity('kitchen', 'milk', 3000)
    first.markSending('kitchen')
    storageEvent()
    expect(second.sendingElsewhere('kitchen')).toBe(true)
    expect(first.sendingElsewhere('kitchen')).toBe(false)
    vi.advanceTimersByTime(30_000)
    expect(second.sendingElsewhere('kitchen')).toBe(false)
    expect(second.draftFor('kitchen').sending).toBe(true)
  })

  it('stops waiting as soon as the other tab settles it', () => {
    const { storageEvent } = device()
    const first = tab()
    const second = tab()
    first.setQuantity('kitchen', 'milk', 3000)
    first.markSending('kitchen')
    storageEvent()
    first.clear('kitchen')
    storageEvent()
    expect(second.sendingElsewhere('kitchen')).toBe(false)
    expect(second.draftFor('kitchen').quantities).toEqual({})
  })

  it('settles by itself a send found when the app opens, as before', () => {
    device()
    const first = tab()
    first.setQuantity('kitchen', 'milk', 3000)
    first.markSending('kitchen')
    expect(tab().sendingElsewhere('kitchen')).toBe(false)
  })

  it('keeps the order in memory when this device stopped saving it', () => {
    const { storageEvent } = device()
    const drafts = tab()
    drafts.setQuantity('kitchen', 'milk', 1000)
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({}),
      setItem: () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      },
    })
    drafts.setQuantity('kitchen', 'eggs', 1000)
    drafts.setQuantity('kitchen', 'rice', 1000)
    storageEvent()
    expect(drafts.draftFor('kitchen').quantities).toMatchObject({ eggs: 1000, rice: 1000 })
  })
})

describe('a sent order being changed', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.unstubAllGlobals())

  const contents = { quantities: { milk: 24000 }, requests: [], deliveryDate: '2026-11-24', deliveryTime: null, note: '' }

  it('is kept beside the new order, which waits untouched', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'lime', 1000)
    expect(drafts.keyFor('kitchen')).toBe('kitchen')
    drafts.startChange('kitchen', '1050', 1, contents)
    const key = drafts.keyFor('kitchen')
    expect(key).not.toBe('kitchen')
    drafts.setQuantity(key, 'milk', 30000)
    expect(drafts.draftFor(key)).toMatchObject({ quantities: { milk: 30000 }, change: { reference: '1050', base: contents } })
    expect(drafts.draftFor('kitchen').quantities).toEqual({ lime: 1000 })

    drafts.leaveChange(key)
    expect(drafts.keyFor('kitchen')).toBe('kitchen')
    expect(drafts.draftFor('kitchen').quantities).toEqual({ lime: 1000 })
  })

  it('survives a closed app', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
    useDraftStore().startChange('kitchen', '1050', 1, contents)
    setActivePinia(createPinia())
    const drafts = useDraftStore()
    expect(drafts.draftFor(drafts.keyFor('kitchen')).change?.reference).toBe('1050')
  })

  it('leaves the new order alone once saved, unless it was added to the change', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'lime', 1000)
    drafts.startChange('kitchen', '1050', 1, contents)
    drafts.clear(drafts.keyFor('kitchen'))
    expect(drafts.draftFor('kitchen').quantities).toEqual({ lime: 1000 })

    drafts.startChange('kitchen', '1050', 2, contents, { ...contents, quantities: { milk: 24000, lime: 1000 } })
    expect(drafts.draftFor('kitchen').quantities).toEqual({ lime: 1000 })
    drafts.clear(drafts.keyFor('kitchen'))
    expect(drafts.draftFor('kitchen').quantities).toEqual({})
  })

  it('carries on from the order as it is now, but never while a save is being settled', () => {
    const drafts = useDraftStore()
    drafts.startChange('kitchen', '1050', 1, contents)
    const key = drafts.keyFor('kitchen')
    const latest = { ...contents, note: 'Back door' }
    drafts.markSending(key)
    drafts.rebaseChange(key, 2, latest, latest)
    expect(drafts.draftFor(key).change?.revision).toBe(1)
    drafts.unlock(key)
    drafts.rebaseChange(key, 2, latest, latest)
    expect(drafts.draftFor(key)).toMatchObject({ note: 'Back door', change: { revision: 2, base: latest, updated: true } })
  })

  it('writes nothing for a change already left in another tab', () => {
    const drafts = useDraftStore()
    drafts.startChange('kitchen', '1050', 1, contents)
    const key = drafts.keyFor('kitchen')
    drafts.leaveChange(key)
    drafts.setQuantity(key, 'milk', 1000)
    expect(drafts.drafts).not.toHaveProperty([key])
  })

  it('can be emptied before it is sent, and starts again with a new submit key', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 1000)
    drafts.addRequest('kitchen', 'Saffron')
    drafts.setNote('kitchen', 'Back door')
    const key = drafts.draftFor('kitchen').submitKey
    drafts.discard('kitchen')
    expect(drafts.draftFor('kitchen')).toMatchObject({ quantities: {}, requests: [], note: '', deliveryTime: null })
    expect(drafts.draftFor('kitchen').submitKey).not.toBe(key)
  })

  it('cannot be emptied while its send is being settled, nor when it is a sent order being changed', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 1000)
    drafts.markSending('kitchen')
    drafts.discard('kitchen')
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 1000 })
    const base = { quantities: { milk: 1000 }, requests: [], deliveryDate: '2026-12-01', deliveryTime: null, note: '' }
    drafts.startChange('cafeteria', '1001', 1, base)
    drafts.discard(drafts.keyFor('cafeteria'))
    expect(drafts.draftFor(drafts.keyFor('cafeteria')).quantities).toEqual({ milk: 1000 })
  })

  it('goes with the person who signs out, except one the office may already have', () => {
    const drafts = useDraftStore()
    expect(drafts.unsent).toBe(0)
    drafts.setQuantity('kitchen', 'milk', 1000)
    drafts.setQuantity('cafeteria', 'eggs', 1000)
    drafts.setQuantity('bakery', 'flour', 1000)
    drafts.setQuantity('emptied', 'milk', 1000)
    drafts.setQuantity('emptied', 'milk', 0)
    drafts.markSending('bakery')
    expect(drafts.unsent).toBe(2)
    drafts.eraseUnsent()
    expect(drafts.unsent).toBe(0)
    expect(drafts.draftFor('kitchen').quantities).toEqual({})
    expect(drafts.draftFor('bakery')).toMatchObject({ sending: true, quantities: { flour: 1000 } })
  })

  it('puts a request taken out back where it was, once', () => {
    const drafts = useDraftStore()
    const basil = drafts.addRequest('kitchen', 'Basil')
    const thyme = drafts.addRequest('kitchen', 'Thyme')
    drafts.setRequestQuantity('kitchen', basil.id, 3000)
    const kept = { ...drafts.draftFor('kitchen').requests[0]! }
    drafts.removeRequest('kitchen', basil.id)
    drafts.restoreRequest('kitchen', kept, 0)
    drafts.restoreRequest('kitchen', kept, 0)
    expect(drafts.draftFor('kitchen').requests.map(({ id, quantity }) => [id, quantity])).toEqual([[basil.id, 3000], [thyme.id, 1000]])
  })
})
