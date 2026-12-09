import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { useOrder } from './useOrder'

/**
 * Where a screen has no order bar, an order being prepared shows as a cart in the top bar. While a
 * sent order is being changed, the order in hand is that one, and the change strip speaks for it.
 */
export function useTopBarCart(order: ReturnType<typeof useOrder>, hasBar: () => boolean) {
  const { t } = useI18n()
  return computed(() => {
    if (hasBar() || order.change.value || order.isEmpty.value) return undefined
    const products = order.summary.value.productCount
    const requests = order.orderedRequests.value.length
    const contents = [
      ...(products > 0 ? [t('order.summary.products', products)] : []),
      ...(requests > 0 ? [t('order.summary.requests', requests)] : []),
    ]
    return { count: products + requests, label: t('order.cart', { contents: contents.join(', ') }) }
  })
}
