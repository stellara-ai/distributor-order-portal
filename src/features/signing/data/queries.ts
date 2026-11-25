import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import type { DeliveryRecord, SigningRole } from '../model'
import { useSigningSource } from './source'

const root = 'signing'

export function useSignableInvoiceQuery(reference: string, role: SigningRole) {
  const source = useSigningSource()
  return useQuery({ queryKey: [root, source.key, reference, role], queryFn: () => source.getInvoice(reference, role) })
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
