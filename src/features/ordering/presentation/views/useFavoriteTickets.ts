import { clockAt } from '@core/favorites'
import type { IsoDate, Weekday } from '@core/ordering'
import { computed, type ComputedRef, ref } from 'vue'

import type { TicketShown } from '../components/FavoriteTickets.vue'
import { useFavoriteRemove } from './useFavoriteRemove'
import type { useFavorites } from './useFavorites'
import type { useOrder } from './useOrder'

/** Lowercase and without accents, so "leche" finds "Leché" and "LECHE". */
const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** How many of a favorite's products' photos its card shows; the rest are counted over the last. */
export const TICKET_PHOTOS = 6

/**
 * The Favorites tab's cards: each favorite with its products' photos, when it goes, whether it sends on
 * its own and when it next does, those ready first; taking one out with Undo; setting one aside for today; and what failed.
 */
export function useFavoriteTickets(
  order: ReturnType<typeof useOrder>,
  favorites: ReturnType<typeof useFavorites>,
  readyIds: ComputedRef<ReadonlySet<string>>,
  /** A schedule in words: its days, and the time it goes. */
  say: (days: readonly Weekday[], at: string) => { days: string; time: string },
  /** A day in words: "today", "tomorrow" or the short date ("Dec 15"). */
  sayDay: (day: IsoDate, today: IsoDate) => string,
  /** Words searched: only favorites whose name or a product of theirs has them. */
  query: () => string = () => '',
) {
  /** Taken out and being removed: its ticket stays away until the list no longer has it, or comes back if removing failed. */
  const gone = ref(new Set<string>())
  /** What a ticket started and could not finish, said under the tickets. */
  const failed = ref(false)

  const items = computed<TicketShown[]>(() =>
    [...favorites.favorites.value]
      .filter((favorite) => !gone.value.has(favorite.id))
      .sort((a, b) => Number(readyIds.value.has(b.id)) - Number(readyIds.value.has(a.id)))
      .flatMap((favorite) => {
        const shown = favorites.shown(favorite.id, readyIds.value)
        if (!shown) return []
        const words = fold(query().trim())
        if (words !== '' && !fold([shown.name, ...shown.lines.map((line) => line.name)].join(' ')).includes(words)) return []
        const scheduled = favorite.days.length > 0 && order.features.value.schedules
        const auto = scheduled && favorites.sendsItself(favorite)
        const next = scheduled ? favorites.nextOf(favorite) : undefined
        const when = scheduled ? say(favorite.days, favorite.at) : undefined
        // The later of its last send on its own and the last order sent from it by hand.
        const sent = favorites.sends.value.find((send) => send.favoriteId === favorite.id && send.status === 'sent')?.day
        const ordered = favorite.lastOrderedAt && favorites.timeZone.value ? clockAt(favorites.timeZone.value, new Date(favorite.lastOrderedAt)).day : undefined
        const last = [sent, ordered].filter((day): day is IsoDate => day !== undefined).sort().at(-1)
        const photos = shown.lines.flatMap((line) => (line.photo ? [line.photo] : [])).slice(0, TICKET_PHOTOS)
        return [
          {
            id: favorite.id,
            name: favorite.name,
            ready: shown.ready,
            auto,
            photos,
            count: shown.lines.length,
            ...(when ? { schedule: when.days, time: when.time } : {}),
            ...(next ? { next: sayDay(next.day, next.today) } : {}),
            ...(next?.skipped ? { skipped: sayDay(next.skipped, next.today) } : {}),
            ...(last && favorites.today.value ? { last: sayDay(last, favorites.today.value), lastToday: last === favorites.today.value } : {}),
            ...(favorite.madeBy ? { madeBy: favorite.madeBy } : {}),
            ...(shown.total ? { total: shown.total } : {}),
          },
        ]
      }),
  )

  async function attempt(work: () => Promise<unknown>) {
    failed.value = false
    try {
      await work()
    } catch {
      failed.value = true
    }
  }
  const locationId = () => order.locationId.value as string
  const removeNow = (id: string) => favorites.write.mutateAsync({ kind: 'remove', id, locationId: locationId() })
  const skipTicket = (id: string) => attempt(() => favorites.write.mutateAsync({ kind: 'skip', id, locationId: locationId() }))

  const later = useFavoriteRemove((id) => {
    gone.value = new Set(gone.value).add(id)
    attempt(() => removeNow(id)).finally(() => {
      const left = new Set(gone.value)
      left.delete(id)
      gone.value = left
    })
  })

  return { items, later, skipTicket, removeNow, failed }
}
