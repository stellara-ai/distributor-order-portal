import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import { useOfficeSource } from './source'

const listsKey = (sourceKey: string) => ['office', sourceKey, 'price-lists']

/** The price lists, with who orders at each; read only while `enabled`, when given. */
export function usePriceListsQuery(enabled?: Ref<boolean>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: listsKey(source.key), queryFn: () => source.listPriceLists(), ...(enabled ? { enabled } : {}) })
}

/** One list with every price on it. */
export function usePriceListQuery(id: Ref<string>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: computed(() => [...listsKey(source.key), id.value]), queryFn: () => source.getPriceList(id.value) })
}

/** Everything that changes lists or prices reads the lists (and the open one) again after; never retried on its own. */
function useListMutation<T, R>(run: (input: T) => Promise<R>, what: string) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: run,
    retry: 0,
    onError: (error) => console.error(`${what} failed`, error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: listsKey(source.key) }),
  })
}

export function useSavePriceList() {
  const source = useOfficeSource()
  return useListMutation((list: { id?: string; name: string; copyFrom?: string; isDefault: boolean }) => source.savePriceList(list), 'Saving the price list')
}

export function useRemovePriceList() {
  const source = useOfficeSource()
  return useListMutation((id: string) => source.removePriceList(id), 'Removing the price list')
}

export function useSetPrices() {
  const source = useOfficeSource()
  return useListMutation(({ listId, changes }: { listId: string; changes: { productId: string; price: number | null }[] }) => source.setPrices(listId, changes), 'Saving the prices')
}

export function useImportPrices() {
  const source = useOfficeSource()
  return useListMutation(({ listId, table }: { listId: string; table: string[][] }) => source.importPrices(listId, table), 'Importing the prices')
}

/** A client's list or a location's own; the client's page is read again after. */
export function useAssignPriceList() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ target, listId }: { target: { clientId: string } | { locationId: string }; listId: string | null }) => source.assignPriceList(target, listId),
    retry: 0,
    onError: (error) => console.error('Giving out the price list failed', error),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: listsKey(source.key) })
      void queryClient.invalidateQueries({ queryKey: ['office', source.key, 'clients'] })
    },
  })
}
