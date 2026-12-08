import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { EventChange, EventLevelView, EventPlace } from '@core/events'

import { useOfficeSource } from './source'

const eventsKey = (sourceKey: string, place: EventPlace) => ['office', sourceKey, 'events', place.clientId ?? null, place.locationId ?? null]

/** The events of the business, a client or a location, with what each follows from above. */
export function useEventSettingsQuery(place: Ref<EventPlace>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: computed(() => eventsKey(source.key, place.value)), queryFn: () => source.readEventSettings(place.value) })
}

/** The level's view with its own answers changed: shown at once, before the server answers. */
export function withChanges(view: EventLevelView, changes: readonly EventChange[]): EventLevelView {
  const last = view.chain.at(-1)
  if (!last) return view
  const same = (a: Omit<EventChange, 'value'>, b: Omit<EventChange, 'value'>) => a.side === b.side && a.event === b.event && a.setting === b.setting
  const values = [...last.values.filter((value) => !changes.some((change) => same(value, change))), ...changes.flatMap(({ value, ...rest }) => (value === null ? [] : [{ ...rest, value }]))]
  return { ...view, chain: [...view.chain.slice(0, -1), { ...last, values }] }
}

/** A level's own answers, saved as they are tapped and shown at once; never retried on its own. Every level below follows. */
export function useSaveEventSettings(place: Ref<EventPlace>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (changes: readonly EventChange[]) => source.saveEventSettings(place.value, changes),
    retry: 0,
    async onMutate(changes) {
      const key = eventsKey(source.key, place.value)
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<EventLevelView>(key)
      if (before) queryClient.setQueryData(key, withChanges(before, changes))
      return { key, before }
    },
    onError: (error, _changes, context) => {
      if (context?.before) queryClient.setQueryData(context.key, context.before)
      console.error('Saving the events failed', error)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['office', source.key, 'events'] }),
  })
}

/** Whether everyone at the location is told; null follows the level above. */
export function useSaveTellEveryone(place: Ref<EventPlace>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (everyone: boolean | null) => source.saveTellEveryone(place.value, everyone),
    retry: 0,
    onError: (error) => console.error('Saving who is told failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['office', source.key, 'events'] }),
  })
}
