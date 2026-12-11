import { clockAt, type Reminder, type Skip } from '@core/favorites'

import type { FavoritesSource, KeptFavorite, SendRecord } from '../data/favorites'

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
  const sends: (SendRecord & { locationId: string })[] = []

  const at = (locationId: string): KeptFavorite[] => {
    let kept = favorites.get(locationId)
    if (!kept) {
      const lines = latestLines(locationId)
      // Three kinds side by side: one ready on a day, one that sends on its own, one with no days.
      kept =
        lines.length === 0
          ? []
          : [
              { id: `demo-${locationId}`, locationId, name: 'Weekday order', lines, days: [clockAt(ZONE, new Date()).weekday], at: '06:00', madeBy: 'Ana', lastOrderedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() },
              { id: `demo-${locationId}-auto`, locationId, name: 'Dairy, every weekday', lines: lines.slice(0, 2), days: [1, 2, 3, 4, 5], at: '09:00', autoSend: { by: 'Ana' }, madeBy: 'Luis' },
              { id: `demo-${locationId}-loose`, locationId, name: 'Weekend top-up', lines: lines.slice(-3), days: [], at: '09:00' },
            ]
      favorites.set(locationId, kept)
    }
    return kept
  }
  const find = (id: string) => [...favorites.values()].flat().find((favorite) => favorite.id === id)

  return {
    getFavorites: (locationId) =>
      call(() => ({
        favorites: at(locationId),
        skips: skips.filter((skip) => find(skip.favoriteId)?.locationId === locationId),
        reminder: reminders.get(locationId) ?? null,
        timeZone: ZONE,
        sends: sends.filter((send) => send.locationId === locationId),
      })),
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
    setFavoriteLines: (id, lines) =>
      call(() => {
        const favorite = find(id)
        if (favorite) favorite.lines = lines.map((line) => ({ ...line }))
      }),
    removeFavorite: (id) =>
      call(() => {
        for (const [location, kept] of favorites) favorites.set(location, kept.filter((favorite) => favorite.id !== id))
      }),
    skipFavorite: (id) => call(() => void skips.push({ favoriteId: id, day: clockAt(ZONE, new Date()).day })),
    // On, the demo holds today's send at once, as if the location had already ordered, so the question shows.
    setAutoSend: (id, on) =>
      call(() => {
        const favorite = find(id)
        if (!favorite) return
        if (!on) {
          delete favorite.autoSend
          for (const send of sends) if (send.favoriteId === id && (send.status === 'held' || send.status === 'heads_up')) Object.assign(send, { status: 'not_sent', reason: 'turned_off', answeredBy: 'Ana', answeredAt: new Date().toISOString() })
          return
        }
        favorite.autoSend = { by: 'Ana' }
        const { day } = clockAt(ZONE, new Date())
        if (sends.some((send) => send.favoriteId === id && send.day === day)) return
        sends.unshift({ id: `send-${id}-${day}`, locationId: favorite.locationId, favoriteId: id, favoriteName: favorite.name, day, deliveryDate: day, status: 'held', reason: 'already_ordered', reference: null, existing: '1043', setBy: 'Ana', asked: [{ name: 'Ana', channels: ['in_app', 'email'] }], answeredBy: null, answeredAt: null })
      }),
    answerSend: (id, answer) =>
      call(() => {
        const send = sends.find((kept) => kept.id === id)
        if (!send) return
        const by = { answeredBy: 'Ana', answeredAt: new Date().toISOString() }
        if (answer === 'send') Object.assign(send, { status: 'sent', reason: null, reference: '1099', ...by })
        else Object.assign(send, { status: 'not_sent', reason: answer === 'dont_send' ? 'answered_no' : 'stopped', ...by })
        if (answer === 'stop_schedule' && send.favoriteId) delete find(send.favoriteId)?.autoSend
      }),
    setReminder: (reminder) =>
      call(() => {
        if (reminder.days.length === 0) reminders.delete(reminder.locationId)
        else reminders.set(reminder.locationId, { ...reminder, days: [...reminder.days] })
      }),
  }
}
