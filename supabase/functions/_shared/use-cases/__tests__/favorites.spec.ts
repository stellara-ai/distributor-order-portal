import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { type FavoriteStore, removeFavorite, saveFavorite, setFavorite, setReminder, skipFavorite } from '../favorites.ts'

const id = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const locationId = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a20'
const kept = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a31'
const gone = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a32'

const store = (today: string | null = '2026-12-04') => {
  const fake = {
    today: vi.fn(async () => today ?? undefined),
    listed: vi.fn(async (_location: string, ids: string[]) => ids.filter((product) => product !== gone)),
    save: vi.fn(async () => undefined),
    set: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    skip: vi.fn(async () => undefined),
    setReminder: vi.fn(async () => undefined),
  }
  return fake satisfies FavoriteStore
}

describe('starring an order', () => {
  it('keeps its listed products and quantities under a trimmed name, never prices', async () => {
    const favorites = store()
    const result = await saveFavorite(favorites, { id, locationId, name: '  Monday order ', lines: [{ productId: kept, quantity: 2000 }, { productId: gone, quantity: 1000 }], fromOrder: '1040', unitPrice: 999 })
    expect(result).toEqual({ id, kept: 1 })
    expect(favorites.save).toHaveBeenCalledWith({ id, locationId, name: 'Monday order', lines: [{ productId: kept, quantity: 2000 }], fromOrder: '1040' })
  })

  it('refuses one whose products are all no longer listed', async () => {
    const favorites = store()
    await expect(saveFavorite(favorites, { id, locationId, name: 'Old', lines: [{ productId: gone, quantity: 1000 }] })).rejects.toBeInstanceOf(RefusedError)
    expect(favorites.save).not.toHaveBeenCalled()
  })

  it.each([
    { id, locationId, name: '', lines: [{ productId: kept, quantity: 1000 }] },
    { id, locationId, name: 'x'.repeat(41), lines: [{ productId: kept, quantity: 1000 }] },
    { id, locationId, name: 'A', lines: [] },
    { id, locationId, name: 'A', lines: [{ productId: kept, quantity: 0 }] },
    { id, locationId, name: 'A', lines: [{ productId: kept, quantity: 1000 }, { productId: kept, quantity: 2000 }] },
    { id: 'nope', locationId, name: 'A', lines: [{ productId: kept, quantity: 1000 }] },
  ])('refuses %j', async (input) => {
    const favorites = store()
    await expect(saveFavorite(favorites, input)).rejects.toBeInstanceOf(RefusedError)
    expect(favorites.save).not.toHaveBeenCalled()
  })
})

describe('naming and scheduling a favorite', () => {
  it('keeps the name, days and time', async () => {
    const favorites = store()
    await setFavorite(favorites, { id, name: 'Weekend', days: [5, 6], at: '08:30' })
    expect(favorites.set).toHaveBeenCalledWith(id, { name: 'Weekend', days: [5, 6], at: '08:30' })
  })

  it.each([
    { id, name: 'A', days: [7], at: '08:00' },
    { id, name: 'A', days: [1, 1], at: '08:00' },
    { id, name: 'A', days: [1], at: '8:00' },
    { id, name: 'A', days: [1], at: '24:00' },
  ])('refuses %j', async (input) => {
    const favorites = store()
    await expect(setFavorite(favorites, input)).rejects.toBeInstanceOf(RefusedError)
    expect(favorites.set).not.toHaveBeenCalled()
  })
})

describe('setting a favorite aside', () => {
  it('sets it aside for the business’s today', async () => {
    const favorites = store('2026-12-05')
    expect(await skipFavorite(favorites, { id, locationId })).toEqual({ id, day: '2026-12-05' })
    expect(favorites.skip).toHaveBeenCalledWith(id, '2026-12-05')
  })

  it('refuses where the person may not order', async () => {
    const favorites = store(null)
    await expect(skipFavorite(favorites, { id, locationId })).rejects.toBeInstanceOf(RefusedError)
    expect(favorites.skip).not.toHaveBeenCalled()
  })
})

describe('removing a favorite', () => {
  it('removes it by its id', async () => {
    const favorites = store()
    await removeFavorite(favorites, { id })
    expect(favorites.remove).toHaveBeenCalledWith(id)
  })
})

describe('a reminder', () => {
  it('keeps the person’s days and time', async () => {
    const favorites = store()
    await setReminder(favorites, { locationId, days: [1, 4], at: '09:30' })
    expect(favorites.setReminder).toHaveBeenCalledWith(locationId, [1, 4], '09:30')
  })

  it('turns off with no days', async () => {
    const favorites = store()
    await setReminder(favorites, { locationId, days: [], at: '09:30' })
    expect(favorites.setReminder).toHaveBeenCalledWith(locationId, [], '09:30')
  })
})
