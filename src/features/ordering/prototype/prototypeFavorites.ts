import { clockAt, type Reminder, type Skip } from '@core/favorites'

import type { FavoritesSource, KeptFavorite } from '../data/favorites'

const ZONE = 'America/New_York'

/**
 * Favorites on invented data, kept in memory for the visit. Each location starts with one favorite
 * made from its latest order, ready to send today, so the demo shows it.
 */
export function createPrototypeFavorites(
  call: <T>(read: () => T) => Promise<T>,
  latestLines: (locationId: string) => { productId: string; quantity: number }[],
): FavoritesSource {
  const favorites = new Map<string, KeptFavorite[]>()
  const skips: Skip[] = []
  const reminders = new Map<string, Reminder>()

  const at = (locationId: string): KeptFavorite[] => {
    let kept = favorites.get(locationId)
    if (!kept) {
      const lines = latestLines(locationId)
      kept = lines.length === 0 ? [] : [{ id: `demo-${locationId}`, locationId, name: 'Weekday order', lines, days: [clockAt(ZONE, new Date()).weekday], at: '06:00' }]
      favorites.set(locationId, kept)
    }
    return kept
  }
  const find = (id: string) => [...favorites.values()].flat().find((favorite) => favorite.id === id)

  return {
    getFavorites: (locationId) => call(() => ({ favorites: at(locationId), skips: skips.filter((skip) => find(skip.favoriteId)?.locationId === locationId), reminder: reminders.get(locationId) ?? null, timeZone: ZONE })),
    saveFavorite: ({ id, locationId, name, lines, fromOrder }) =>
      call(() => {
        const kept = at(locationId)
        if (!kept.some((favorite) => favorite.id === id)) kept.push({ id, locationId, name, lines, days: [], at: '09:00', ...(fromOrder ? { fromOrder } : {}) })
      }),
    setFavorite: ({ id, name, days, at: time }) =>
      call(() => {
        const favorite = find(id)
        if (favorite) Object.assign(favorite, { name, days: [...new Set(days)].sort(), at: time })
      }),
    removeFavorite: (id) =>
      call(() => {
        for (const [location, kept] of favorites) favorites.set(location, kept.filter((favorite) => favorite.id !== id))
      }),
    skipFavorite: (id) => call(() => void skips.push({ favoriteId: id, day: clockAt(ZONE, new Date()).day })),
    setReminder: (reminder) =>
      call(() => {
        if (reminder.days.length === 0) reminders.delete(reminder.locationId)
        else reminders.set(reminder.locationId, reminder)
      }),
  }
}
