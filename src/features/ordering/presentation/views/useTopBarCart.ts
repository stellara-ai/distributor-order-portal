import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { useOrder } from './useOrder'

/**
 * An order being prepared shows as a cart in the top bar, with how many it holds, on every ordering
 * screen while it has anything in it (owner, 2026-12-12), the order panel or bar beside it or not. While a
 * sent order is being changed, the order in hand is that one, and the change strip speaks for it.
 */
export function useTopBarCart(order: ReturnType<typeof useOrder>) {
  const { t } = useI18n()
  return computed(() => {
    if (order.change.value || order.isEmpty.value) return undefined
    const products = order.summary.value.productCount
    const requests = order.orderedRequests.value.length
    const contents = [
      ...(products > 0 ? [t('order.summary.products', products)] : []),
      ...(requests > 0 ? [t('order.summary.requests', requests)] : []),
    ]
    return { count: products + requests, label: t('order.cart', { contents: contents.join(', ') }) }
  })
}
