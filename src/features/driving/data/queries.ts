import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { IsoDate } from '@core/ordering'
import type { DriveStop } from '../model'
import { useDrivingSource } from './source'

const root = 'driving'

export function useDriveSessionQuery() {
  const source = useDrivingSource()
  return useQuery({ queryKey: [root, source.key, 'session'], queryFn: () => source.getSession(), staleTime: 3_600_000 })
}

export function useDriveDaysQuery() {
  const source = useDrivingSource()
  return useQuery({ queryKey: [root, source.key, 'days'], queryFn: () => source.getDays(), refetchInterval: 300_000 })
}

/** The day's stops, read again every half minute so the office's changes reach the truck. */
export function useStopsQuery(day: Ref<IsoDate | undefined>) {
  const source = useDrivingSource()
  return useQuery({
    queryKey: [root, source.key, 'stops', day],
    queryFn: () => source.getStops(day.value as IsoDate),
    enabled: computed(() => day.value !== undefined),
    refetchInterval: 30_000,
  })
}

/**
 * Ticks lines on or off the truck. The screen shows it at once; if the server refuses or cannot
 * be reached, the tick goes back and the screen says so.
 */
export function useSetLoaded(day: Ref<IsoDate | undefined>) {
  const source = useDrivingSource()
  const queryClient = useQueryClient()
  const key = computed(() => [root, source.key, 'stops', day.value])
  return useMutation({
    mutationFn: ({ items, loaded }: { items: string[]; loaded: boolean }) => source.setLoaded(items, loaded),
    retry: 0,
    async onMutate({ items, loaded }) {
      await queryClient.cancelQueries({ queryKey: key.value })
      const before = queryClient.getQueryData<DriveStop[]>(key.value)
      const wanted = new Set(items)
      queryClient.setQueryData<DriveStop[]>(key.value, (stops) =>
        stops?.map((stop) => ({
          ...stop,
          lines: stop.lines.map((line) => {
            if (!wanted.has(line.id)) return line
            if (loaded) return { ...line, loaded: line.quantity }
            const rest = { ...line }
            delete rest.loaded
            return rest
          }),
        })),
      )
      return { before }
    },
    onError(error, _vars, context) {
      console.error('Loading the truck failed', error)
      if (context?.before) queryClient.setQueryData(key.value, context.before)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key.value }),
  })
}
