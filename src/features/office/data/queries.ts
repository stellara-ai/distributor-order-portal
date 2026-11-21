import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { useOfficeSource } from './source'

const root = 'office'

export function useOfficeSessionQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'session'], queryFn: () => source.getSession() })
}

/** Every order, refreshed every half minute so new orders arrive while the inbox is open. */
export function useOfficeOrdersQuery() {
  const source = useOfficeSource()
  return useQuery({
    queryKey: [root, source.key, 'orders'],
    queryFn: () => source.listOrders(),
    refetchInterval: 30_000,
  })
}

/** Confirming is never retried on its own: the person sees a failure and taps again, which is safe. */
export function useConfirmOrder() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (reference: string) => source.confirmOrder(reference),
    retry: 0,
    // The screen shows the person a plain message; the cause is kept for whoever investigates.
    onError: (error) => console.error('Confirming the order failed', error),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}
