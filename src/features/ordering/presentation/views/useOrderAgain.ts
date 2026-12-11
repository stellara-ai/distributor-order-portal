import { type Ref, ref } from 'vue'
import { useRouter } from 'vue-router'

import { askedQuantities } from '../../model/change'
import type { PastOrder } from '../../model'
import type { useOrder } from './useOrder'

type Order = ReturnType<typeof useOrder>

/**
 * Order again: a past order's products, at their quantities, become the cart. An empty cart takes
 * them at once; one with products asks first (`askToReplace`), then `apply` the one waiting. A
 * product the business no longer lists is left out. Then back to the list the chef came from.
 */
export function useOrderAgain(order: Order, locked: Ref<boolean>, backTo: Ref<'order-usual' | 'order-favorites'>, askToReplace: () => void) {
  const router = useRouter()
  const pending = ref<PastOrder>()

  function apply(past: PastOrder) {
    const key = order.draftKey.value
    if (!key || order.change.value) return
    const listed = Object.entries(askedQuantities(past)).filter(([productId]) => order.productsById.value.has(productId))
    order.drafts.replaceQuantities(key, Object.fromEntries(listed))
    router.push({ name: backTo.value })
  }

  function orderAgain(past: PastOrder) {
    if (locked.value || order.change.value) return
    if (order.isEmpty.value) apply(past)
    else {
      pending.value = past
      askToReplace()
    }
  }

  return { pending, orderAgain, apply }
}
