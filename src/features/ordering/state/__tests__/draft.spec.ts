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
