import { computed } from 'vue'

import type { useOrder } from './useOrder'

/** Each product's photo by its id, where the business shows photos: none, and the lines have none. */
export function useProductPhotos(order: Pick<ReturnType<typeof useOrder>, 'showPhotos' | 'productsById'>) {
  return computed(() => {
    const found = new Map<string, string>()
    if (!order.showPhotos.value) return found
    for (const [id, product] of order.productsById.value) if (product.photo) found.set(id, product.photo)
    return found
  })
}
