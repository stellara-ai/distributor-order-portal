import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { IsoDate } from '@core/ordering'
import type { DriveOrder } from '../model'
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

/** The day's orders, read again every half minute so the office's changes reach the truck. */
export function useOrdersQuery(day: Ref<IsoDate | undefined>) {
  const source = useDrivingSource()
  return useQuery({
    queryKey: [root, source.key, 'orders', day],
    queryFn: () => source.getOrders(day.value as IsoDate),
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
  const key = computed(() => [root, source.key, 'orders', day.value])
  return useMutation({
    mutationFn: ({ items, loaded }: { items: string[]; loaded: boolean }) => source.setLoaded(items, loaded),
    retry: 0,
    async onMutate({ items, loaded }) {
      await queryClient.cancelQueries({ queryKey: key.value })
      const before = queryClient.getQueryData<DriveOrder[]>(key.value)
      const wanted = new Set(items)
      queryClient.setQueryData<DriveOrder[]>(key.value, (orders) =>
        orders?.map((order) => ({
          ...order,
          lines: order.lines.map((line) => {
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

/**
 * Invoices orders from the stop, one after another, each as it was read: one or every one there.
 * Stops at the first that is refused, which the screen says; the list is read again either way.
 */
export function useInvoiceOrders(day: Ref<IsoDate | undefined>) {
  const source = useDrivingSource()
  const queryClient = useQueryClient()
  return useMutation({
    async mutationFn(orders: { reference: string; revision: number }[]) {
      for (const { reference, revision } of orders) await source.invoiceOrder(reference, revision)
    },
    retry: 0,
    onError: (error) => console.error('Invoicing failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders', day.value] }),
  })
}

/** The order the driver chose for the day's stops. */
export function useStopOrderQuery(day: Ref<IsoDate | undefined>) {
  const source = useDrivingSource()
  return useQuery({
    queryKey: [root, source.key, 'stop-order', day],
    queryFn: () => source.getStopOrder(day.value as IsoDate),
    enabled: computed(() => day.value !== undefined),
  })
}

/** Saves the order of the stops. The list shows it at once; if it cannot be saved, it goes back and the screen says so. */
export function useSetStopOrder(day: Ref<IsoDate | undefined>) {
  const source = useDrivingSource()
  const queryClient = useQueryClient()
  const key = computed(() => [root, source.key, 'stop-order', day.value])
  return useMutation({
    mutationFn: (locations: string[]) => source.setStopOrder(day.value as IsoDate, locations),
    retry: 0,
    async onMutate(locations) {
      await queryClient.cancelQueries({ queryKey: key.value })
      const before = queryClient.getQueryData<string[]>(key.value)
      queryClient.setQueryData(key.value, locations)
      return { before }
    },
    onError(error, _locations, context) {
      console.error('Saving the stop order failed', error)
      queryClient.setQueryData(key.value, context?.before)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key.value }),
  })
}

/** The products' photos for the lists, when the business shows them. Links last an hour, so they are read again after 45 minutes. */
export function useLinePhotos() {
  const source = useDrivingSource()
  const session = useDriveSessionQuery()
  const shown = computed(() => session.data.value !== undefined && session.data.value.brand.productPhotos !== false)
  const photos = useQuery({ queryKey: [root, source.key, 'product-photos'], queryFn: () => source.productPhotos(), enabled: shown, staleTime: 45 * 60_000 })
  return computed(() => (shown.value ? (photos.data.value ?? {}) : undefined))
}
