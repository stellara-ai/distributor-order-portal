import type { PastOrder } from '@/shared/orderTypes'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { ProductLook } from '@core/customerFeatures'

import type { CancelAsk, OrderChange, OrderSubmission } from '../model'
import { useOrderingSource } from './source'
import type { CustomerExport } from './customerExport'

const root = 'ordering'

export function useSessionQuery() {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'session'],
    queryFn: () => source.getSession(),
  })
}

/** The person's list or pictures, kept on the server; the device already shows it. */
export function useSaveProductLook() {
  const source = useOrderingSource()
  return useMutation({ mutationFn: (look: ProductLook) => source.setProductLook(look) })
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

/** What the location owes and each invoice's standing; null unless its people may see it. Read again with the orders. */
export function useLocationMoneyQuery(locationId: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'money', locationId],
    queryFn: () => source.locationMoney(locationId.value as string),
    enabled: computed(() => locationId.value !== undefined),
  })
}

export function useHistoryQuery(locationId: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'history', locationId],
    queryFn: () => source.getHistory(locationId.value as string),
    enabled: computed(() => locationId.value !== undefined),
    // An invoice on its way is there within a few minutes.
    refetchInterval: ({ state }) => (state.data?.some(({ invoice }) => invoice === 'coming') ? 20_000 : false),
  })
}

/** Which location an order asked for by its number is at, asked for only when the location on screen does not have it. */
export function useOrderPlaceQuery(reference: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'order-place', reference],
    queryFn: () => source.locationOfOrder(reference.value as string),
    enabled: computed(() => reference.value !== undefined),
    staleTime: Infinity,
  })
}

/** The same history, asked for only while an order is being changed, and again every half minute: the office may confirm it meanwhile. */
export function useChangingHistoryQuery(locationId: Ref<string | undefined>, changing: Ref<boolean>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'history', locationId],
    queryFn: () => source.getHistory(locationId.value as string),
    enabled: computed(() => locationId.value !== undefined && changing.value),
    refetchInterval: 30_000,
  })
}

/** Loads again whatever failed to load. A list that waits on the session follows once it arrives. */
export function useReloadFailed() {
  const source = useOrderingSource()
  const queryClient = useQueryClient()
  return () =>
    queryClient.refetchQueries({
      queryKey: [root, source.key],
      type: 'active',
      predicate: (query) => query.state.status === 'error',
    })
}

/**
 * Sending is never retried on its own. While a send is unresolved the order stays
 * locked on the device, and the screens ask whether it arrived (`useFindSubmitted`).
 */
export function useSendOrder() {
  const source = useOrderingSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: [root, source.key, 'submit'],
    mutationFn: (send: OrderSubmission | OrderChange) => ('reference' in send ? source.changeOrder(send) : source.submitOrder(send)),
    retry: 0,
    // The screen shows the person a plain message; the cause is kept for whoever investigates.
    onError: (error, send) => {
      console.error('Sending the order failed', error)
      // It may be refused for a day or a time the office no longer offers, or an order it has confirmed: read those again.
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: [root, source.key, 'session'] }),
        queryClient.invalidateQueries({ queryKey: [root, source.key, 'history', send.locationId] }),
      ])
    },
    onSuccess: (order) =>
      queryClient.invalidateQueries({ queryKey: [root, source.key, 'history', order.locationId] }),
  })
}

/** Never retried on its own; pressing it again is safe. Whatever the answer, the orders are read again. */
export function useAskToCancel() {
  const source = useOrderingSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ask: CancelAsk) => source.askToCancel(ask),
    retry: 0,
    onError: (error, ask) => {
      console.error('Asking to cancel the order failed', error)
      // Not waited for: without a connection the list's own retries would hold back the message.
      void queryClient.invalidateQueries({ queryKey: [root, source.key, 'history', ask.locationId] })
    },
    onSuccess: (_order, ask) => queryClient.invalidateQueries({ queryKey: [root, source.key, 'history', ask.locationId] }),
  })
}

/** How many sends are in the air right now, whichever screen started them. */
export function useSendsInFlight() {
  const source = useOrderingSource()
  return useIsMutating({ mutationKey: [root, source.key, 'submit'] })
}

/** Asks whether a send reached the office; when it did, the location's history is refreshed. */
export function useFindSubmitted() {
  const source = useOrderingSource()
  const queryClient = useQueryClient()
  return async (submitKey: string) => {
    const order = await source.findSubmitted(submitKey)
    if (order) await queryClient.invalidateQueries({ queryKey: [root, source.key, 'history', order.locationId] })
    return order
  }
}

/** The signature on an order's invoice, read while the order is open. */
export function useSignatureQuery(path: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'signature', path],
    queryFn: () => source.signatureLink(path.value as string),
    enabled: computed(() => path.value !== undefined),
    // The link ends after a quarter of an hour.
    staleTime: 600_000,
  })
}

/** The open order's invoice, linked before it is pressed: a phone opens nothing that had to wait. */
export function useInvoiceLinkQuery(path: Ref<string | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: [root, source.key, 'invoice', path],
    queryFn: () => source.invoiceLink(path.value as string),
    enabled: computed(() => path.value !== undefined),
    // The link ends after a quarter of an hour.
    staleTime: 600_000,
    refetchInterval: 600_000,
  })
}

/** The open order's recorded steps, read again whenever the order changes. */
export function useOrderHistoryQuery(order: Ref<PastOrder | undefined>) {
  const source = useOrderingSource()
  return useQuery({
    queryKey: computed(() => [root, source.key, 'order-history', order.value?.locationId, order.value?.reference, order.value?.revision, order.value?.status, order.value?.signed?.length]),
    queryFn: () => source.orderHistory(order.value?.locationId as string, order.value?.reference as string),
    enabled: computed(() => order.value !== undefined),
  })
}

/** Saves the orders shown, their invoices, or the PDFs as a file; never retried on its own. Gives how many it held. */
export function useCustomerExport() {
  const source = useOrderingSource()
  return useMutation({
    mutationFn: (request: CustomerExport) => source.exportForCustomer(request),
    retry: 0,
    onError: (error) => console.error('Exporting failed', error),
  })
}
