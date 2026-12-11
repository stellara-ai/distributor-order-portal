import type { Reminder } from '@core/favorites'
import type { SendAnswer } from '@core/scheduledSends'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { FavoriteChange, NewFavorite } from './favorites'
import { useOrderingSource } from './source'

const root = 'ordering'

/** A location's favorites, what is set aside today, and the person's reminder there. Checked again every few minutes, so one comes ready on time. */
export function useFavoritesQuery(locationId: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'favorites', locationId],
    queryFn: () => source.getFavorites(locationId.value as string),
    enabled: computed(() => locationId.value !== undefined),
    refetchInterval: 5 * 60_000,
  })
}

/** One write to favorites or a reminder; the location's favorites are read again after it, worked or not. */
export type FavoritesWrite =
  | { kind: 'save'; favorite: NewFavorite }
  | { kind: 'set'; change: FavoriteChange }
  | { kind: 'lines'; id: string; lines: NewFavorite['lines']; locationId: string }
  | { kind: 'remove'; id: string; locationId: string }
  | { kind: 'skip'; id: string; locationId: string }
  | { kind: 'reminder'; reminder: Reminder }
  | { kind: 'autoSend'; id: string; on: boolean; locationId: string }
  | { kind: 'answer'; id: string; answer: SendAnswer; locationId: string }

const locationOf = (write: FavoritesWrite): string =>
  write.kind === 'save' ? write.favorite.locationId : write.kind === 'set' ? write.change.locationId : write.kind === 'reminder' ? write.reminder.locationId : write.locationId

export function useFavoritesWrite() {
  const source = useOrderingSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (write: FavoritesWrite) => {
      if (write.kind === 'save') return source.saveFavorite(write.favorite)
      if (write.kind === 'set') return source.setFavorite(write.change)
      if (write.kind === 'lines') return source.setFavoriteLines(write.id, write.lines)
      if (write.kind === 'remove') return source.removeFavorite(write.id)
      if (write.kind === 'skip') return source.skipFavorite(write.id, write.locationId)
      if (write.kind === 'autoSend') return source.setAutoSend(write.id, write.on)
      if (write.kind === 'answer') return source.answerSend(write.id, write.answer)
      return source.setReminder(write.reminder)
    },
    onSettled: async (_result, _error, write) => {
      await queryClient.invalidateQueries({ queryKey: [root, source.key, 'favorites', locationOf(write)] })
      // "Send it" made an order: the location's orders are read again.
      if (write.kind === 'answer') await queryClient.invalidateQueries({ queryKey: [root, source.key] })
    },
  })
}
