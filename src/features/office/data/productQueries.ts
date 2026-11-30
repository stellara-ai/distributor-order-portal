import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import type { Ref } from 'vue'

import type { ProductValues } from '@core/products'

import { useOfficeSource } from './source'

/** The office's cache key for the products, under the office's own. */
const productsKey = (sourceKey: string) => ['office', sourceKey, 'products']

/** The business's products and categories, for Negocio, Productos; read only while `enabled`, when given. */
export function useProductsQuery(enabled?: Ref<boolean>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: productsKey(source.key), queryFn: () => source.listProducts(), ...(enabled ? { enabled } : {}) })
}

/** Adding or changing one product: never retried on its own; the products are read again after. */
export function useSaveProduct() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (product: ProductValues) => source.saveProduct(product),
    retry: 0,
    onError: (error) => console.error('Saving the product failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: productsKey(source.key) }),
  })
}

/** Bringing back a spreadsheet: never retried on its own (a second press is safe: it changes nothing more). */
export function useImportProducts() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (table: string[][]) => source.importProducts(table),
    retry: 0,
    onError: (error) => console.error('Importing the products failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: productsKey(source.key) }),
  })
}
