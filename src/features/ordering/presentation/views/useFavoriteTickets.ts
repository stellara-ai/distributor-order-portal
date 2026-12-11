import type { Weekday } from '@core/ordering'
import { computed, type ComputedRef, ref } from 'vue'

import type { TicketShown } from '../components/FavoriteTickets.vue'
import { useFavoriteRemove } from './useFavoriteRemove'
import type { useFavorites } from './useFavorites'
import type { useOrder } from './useOrder'

/** How many of a favorite's products its ticket lists; the rest are counted. */
export const TICKET_LINES = 4

/**
 * The Favorites tab's tickets: each favorite with its first products, when it goes and whether it sends
 * on its own, those ready first; taking one out with Undo; setting one aside for today; and what failed.
 */
export function useFavoriteTickets(
  order: ReturnType<typeof useOrder>,
  favorites: ReturnType<typeof useFavorites>,
  readyIds: ComputedRef<ReadonlySet<string>>,
  say: (days: readonly Weekday[], at: string) => string,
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
        const scheduled = favorite.days.length > 0 && order.features.value.schedules
        return [
          {
            id: favorite.id,
            name: favorite.name,
            ready: shown.ready,
            auto: scheduled && favorites.sendsItself(favorite),
            lines: shown.lines.slice(0, TICKET_LINES),
            more: Math.max(0, shown.lines.length - TICKET_LINES),
            ...(scheduled ? { schedule: say(favorite.days, favorite.at) } : {}),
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
