import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, onScopeDispose, type Ref } from 'vue'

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

/** Setting or taking off a product's photo: never retried on its own; the products are read again after. */
export function useSetProductPhoto() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ productId, photo }: { productId: string; photo: { large: Blob; thumb: Blob } | null }) => source.setProductPhoto(productId, photo),
    retry: 0,
    onError: (error) => console.error('Saving the product photo failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: productsKey(source.key) }),
  })
}

/** Where the products' small photos can be shown from, by path; read again as the paths change. */
export function useProductPhotoLinks(paths: Ref<string[]>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: computed(() => ['office', source.key, 'product-photo-links', paths.value]), queryFn: () => source.productPhotoLinks(paths.value), enabled: computed(() => paths.value.length > 0) })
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

const requestsKey = (sourceKey: string) => ['office', sourceKey, 'photo-requests']

/**
 * Photos asked of the generator that are on their way or wait for an answer, read again the moment
 * one changes (and the products with them, since a photo may have been taken at once).
 */
export function usePhotoRequestsQuery(enabled: Ref<boolean>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  onScopeDispose(
    source.listenForPhotoRequests(() => {
      void queryClient.invalidateQueries({ queryKey: requestsKey(source.key) })
      void queryClient.invalidateQueries({ queryKey: productsKey(source.key) })
    }),
  )
  return useQuery({ queryKey: requestsKey(source.key), queryFn: () => source.listPhotoRequests(), enabled, refetchInterval: 60_000 })
}

/** Asking for a photo: answers at once; never retried on its own (a second press starts nothing new). */
export function useGeneratePhoto() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (productId: string) => source.generateProductPhoto(productId),
    retry: 0,
    onError: (error) => console.error('Asking for a photo failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: requestsKey(source.key) }),
  })
}

/** Keep, Discard or Undo a generated photo. */
export function useAnswerPhoto() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ requestId, answer }: { requestId: string; answer: 'keep' | 'discard' | 'undo' }) => source.answerProductPhoto(requestId, answer),
    retry: 0,
    onError: (error) => console.error('Answering the photo failed', error),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: requestsKey(source.key) })
      void queryClient.invalidateQueries({ queryKey: productsKey(source.key) })
    },
  })
}
