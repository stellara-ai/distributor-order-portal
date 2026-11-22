import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { type OfficeLineEdit, useOfficeSource } from './source'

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

/** Undo, like Confirm, is never retried on its own; pressing it again is safe. */
export function useUndoConfirm() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (reference: string) => source.undoConfirm(reference),
    retry: 0,
    onError: (error) => console.error('Undoing the confirmation failed', error),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}

/** Like confirming, a change is never retried on its own; saving the same change again gives the same order. */
export function useEditLine() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, edit }: { reference: string; edit: OfficeLineEdit }) => source.editLine(reference, edit),
    retry: 0,
    onError: (error) => console.error('Changing the order line failed', error),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}
