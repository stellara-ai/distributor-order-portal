import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { OrderSubmission } from '../model'
import { useOrderingSource } from './source'

const root = 'ordering'

export function useSessionQuery() {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'session'],
    queryFn: () => source.getSession(),
  })
}

export function useCatalogQuery(locationId: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'catalog', locationId],
    queryFn: () => source.getCatalog(locationId.value as string),
    enabled: computed(() => locationId.value !== undefined),
  })
}

export function useUsualQuery(locationId: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'usual', locationId],
    queryFn: () => source.getUsual(locationId.value as string),
    enabled: computed(() => locationId.value !== undefined),
  })
}

export function useHistoryQuery(locationId: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'history', locationId],
    queryFn: () => source.getHistory(locationId.value as string),
    enabled: computed(() => locationId.value !== undefined),
  })
}

/** Sending is never retried on its own: the person sees the failure and taps Retry. */
export function useSubmitOrder() {
  const source = useOrderingSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (submission: OrderSubmission) => source.submitOrder(submission),
    retry: 0,
    // The screen shows the person a plain message; the cause is kept for whoever investigates.
    onError: (error) => console.error('Sending the order failed', error),
    onSuccess: (order) =>
      queryClient.invalidateQueries({ queryKey: [root, source.key, 'history', order.locationId] }),
  })
}
