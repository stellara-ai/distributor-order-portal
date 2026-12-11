import { describe, expect, it, vi } from 'vitest'

import { type CustomerFeatures, featuresInForce } from '../../core/customerFeatures.ts'
import { RefusedError } from '../../core/orderInput.ts'
import type { Weekday } from '../../core/ordering.ts'
import { type FavoriteStore, removeFavorite, saveFavorite, setFavorite, setFavoriteAutoSend, setFavoriteLines, setReminder, skipFavorite } from '../favorites.ts'

const id = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const locationId = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a20'
const kept = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a31'
const gone = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a32'

const store = (today: string | null = '2026-12-04', features: Partial<CustomerFeatures> = {}, keptDays: Weekday[] = []) => {
  const fake = {
    features: vi.fn(async () => (today === null ? undefined : featuresInForce(features))),
    favorite: vi.fn(async () => ({ locationId, days: keptDays, cutoff: '18:00:00' as string | null })),
    today: vi.fn(async () => today ?? undefined),
    listed: vi.fn(async (_location: string, ids: string[]) => ids.filter((product) => product !== gone)),
    save: vi.fn(async () => undefined),
    set: vi.fn(async () => undefined),
    setLines: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    skip: vi.fn(async () => undefined),
    setReminder: vi.fn(async () => undefined),
    setAutoSend: vi.fn(async () => undefined),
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

describe('updating a favorite from the order in hand', () => {
  it('replaces its products with those still listed, at their quantities', async () => {
    const favorites = store()
    const result = await setFavoriteLines(favorites, { id, lines: [{ productId: kept, quantity: 3000 }, { productId: gone, quantity: 1000 }] })
    expect(result).toEqual({ id, kept: 1 })
    expect(favorites.setLines).toHaveBeenCalledWith(id, [{ productId: kept, quantity: 3000 }])
  })

  it('refuses one removed meanwhile, one whose products are all gone, and where favorites are off', async () => {
    const removed = store()
    removed.favorite.mockResolvedValueOnce(undefined as never)
    await expect(setFavoriteLines(removed, { id, lines: [{ productId: kept, quantity: 1000 }] })).rejects.toMatchObject({ refusal: 'stale' })
    await expect(setFavoriteLines(store(), { id, lines: [{ productId: gone, quantity: 1000 }] })).rejects.toBeInstanceOf(RefusedError)
    const off = store('2026-12-04', { favorites: false })
    await expect(setFavoriteLines(off, { id, lines: [{ productId: kept, quantity: 1000 }] })).rejects.toMatchObject({ refusal: 'not_allowed' })
    expect(off.setLines).not.toHaveBeenCalled()
  })

  it.each([
    { id, lines: [] },
    { id, lines: [{ productId: kept, quantity: 0 }] },
    { id, lines: [{ productId: kept, quantity: 1000 }, { productId: kept, quantity: 2000 }] },
  ])('refuses %j', async (input) => {
    const favorites = store()
    await expect(setFavoriteLines(favorites, input)).rejects.toBeInstanceOf(RefusedError)
    expect(favorites.setLines).not.toHaveBeenCalled()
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

  it('refuses a time at or after the ordering cutoff, but keeps a later time on a favorite with no days', async () => {
    const favorites = store()
    await expect(setFavorite(favorites, { id, name: 'Late', days: [5], at: '18:00' })).rejects.toBeInstanceOf(RefusedError)
    await setFavorite(favorites, { id, name: 'Late', days: [5], at: '17:30' })
    await setFavorite(favorites, { id, name: 'Kept', days: [], at: '20:00' })
    expect(favorites.set).toHaveBeenCalledTimes(2)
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

describe('what the business has turned off', () => {
  const refusal = (failure: unknown) => (failure instanceof RefusedError ? failure.refusal : failure)
  const line = [{ productId: kept, quantity: 1000 }]

  it('refuses a new favorite when favorites are off', async () => {
    const favorites = store('2026-12-04', { favorites: false })
    expect(refusal(await saveFavorite(favorites, { id, locationId, name: 'Friday', lines: line }).catch((failure: unknown) => failure))).toBe('not_allowed')
    expect(favorites.save).not.toHaveBeenCalled()
  })

  it('refuses new days when days are off, but keeps a rename with the days as they were', async () => {
    const favorites = store('2026-12-04', { schedules: false }, [5])
    expect(refusal(await setFavorite(favorites, { id, name: 'Friday', days: [1, 5], at: '08:00' }).catch((failure: unknown) => failure))).toBe('not_allowed')
    await setFavorite(favorites, { id, name: 'Friday order', days: [5], at: '08:00' })
    expect(favorites.set).toHaveBeenCalledTimes(1)
  })

  it('refuses a reminder when reminders are off, and still lets one be turned off', async () => {
    const favorites = store('2026-12-04', { reminders: false })
    expect(refusal(await setReminder(favorites, { locationId, days: [1], at: '09:00' }).catch((failure: unknown) => failure))).toBe('not_allowed')
    await setReminder(favorites, { locationId, days: [], at: '09:00' })
    expect(favorites.setReminder).toHaveBeenCalledWith(locationId, [], '09:00')
  })

  it('still removes a favorite when favorites are off', async () => {
    const favorites = store('2026-12-04', { favorites: false })
    await removeFavorite(favorites, { id })
    expect(favorites.remove).toHaveBeenCalledWith(id)
  })
})

describe('a favorite that sends on its own', () => {
  it('turns on where the business allows it and the favorite has days', async () => {
    const favorites = store('2026-12-04', { autoSend: true }, [1, 3])
    expect(await setFavoriteAutoSend(favorites, { id, on: true })).toEqual({ id, on: true })
    expect(favorites.setAutoSend).toHaveBeenCalledWith(id, true)
  })

  it('refuses to turn on where the business has not allowed it (off by default)', async () => {
    const favorites = store('2026-12-04', {}, [1, 3])
    await expect(setFavoriteAutoSend(favorites, { id, on: true })).rejects.toMatchObject({ refusal: 'not_allowed' })
    expect(favorites.setAutoSend).not.toHaveBeenCalled()
  })

  it('refuses to turn on a favorite with no days', async () => {
    const favorites = store('2026-12-04', { autoSend: true }, [])
    await expect(setFavoriteAutoSend(favorites, { id, on: true })).rejects.toMatchObject({ refusal: 'invalid' })
  })

  it('always turns off, even where the business has since turned it off', async () => {
    const favorites = store('2026-12-04', { autoSend: false }, [1])
    await setFavoriteAutoSend(favorites, { id, on: false })
    expect(favorites.setAutoSend).toHaveBeenCalledWith(id, false)
  })

  it('refuses a favorite removed meanwhile', async () => {
    const favorites = store('2026-12-04', { autoSend: true }, [1])
    favorites.favorite.mockResolvedValueOnce(undefined as never)
    await expect(setFavoriteAutoSend(favorites, { id, on: true })).rejects.toMatchObject({ refusal: 'stale' })
  })
})
