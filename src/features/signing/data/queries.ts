import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { DeliveryRecord, SigningRole } from '../model'
import { useSigningSource } from './source'

const root = 'signing'

export function useSignableInvoiceQuery(reference: string, role: SigningRole) {
  const source = useSigningSource()
  return useQuery({
    queryKey: [root, source.key, reference, role],
    queryFn: () => source.getInvoice(reference, role),
    // Its PDF follows the invoice by a moment.
    refetchInterval: ({ state }) => (state.data?.file === 'coming' ? 20_000 : false),
  })
}

/** Linked before it is pressed: a phone opens nothing that had to wait. */
export function useInvoiceLinkQuery(path: Ref<string | undefined>) {
  const source = useSigningSource()
  return useQuery({
    queryKey: [root, source.key, 'invoice', path],
    queryFn: () => source.invoiceLink(path.value as string),
    enabled: computed(() => path.value !== undefined),
    // The link ends after a quarter of an hour.
    staleTime: 600_000,
    refetchInterval: 600_000,
  })
}

/** Never retried on its own: the signature stays on the screen and the person saves again, which records once. */
export function useRecordDelivery() {
  const source = useSigningSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (delivery: DeliveryRecord) => source.record(delivery),
    retry: 0,
    onError: (error) => console.error('Recording the delivery failed', error),
    // The order is delivered or signed now, on the office's screens and the chef's.
    onSettled: () => queryClient.invalidateQueries(),
  })
}
