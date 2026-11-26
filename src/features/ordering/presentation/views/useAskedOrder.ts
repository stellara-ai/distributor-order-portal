import { computed, nextTick, type Ref, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { useDesk } from '@/shared/useDesk'
import type { PastOrder } from '../../model'

/**
 * The order "Your orders" was opened for, named in its address, such as by "See order"
 * on Review. A phone or tablet opens it in place and marks it until another is opened;
 * a desk shows it in its panel. Any screen brings it into view, once it has loaded.
 */
export function useAskedOrder({ orders, today, showOlder }: { orders: Ref<PastOrder[]>; today: Ref<string | undefined>; showOlder: Ref<boolean> }) {
  const route = useRoute()
  const desk = useDesk()
  const asked = computed(() => orders.value.find((item) => item.reference === route.query.order))
  /** The order open in place, on a phone or tablet. */
  const open = ref<string>()
  const marked = ref<string>()

  function rowOf(reference: string) {
    return document.querySelector<HTMLElement>(`[data-order="${CSS.escape(reference)}"]`)
  }

  watch(
    // The list is there once both its orders and today have loaded.
    () => (asked.value && today.value ? `${asked.value.reference} ${desk.value}` : undefined),
    async (ready) => {
      const reference = asked.value?.reference
      if (!ready || !reference) return
      if (!desk.value) open.value = marked.value = reference
      await nextTick()
      if (!rowOf(reference)) showOlder.value = true
      await nextTick()
      // After the router has put the new screen at its top.
      await new Promise(requestAnimationFrame)
      rowOf(reference)?.scrollIntoView({ block: 'nearest' })
      if (!desk.value) rowOf(reference)?.focus({ preventScroll: true })
    },
    { immediate: true, flush: 'post' },
  )

  /** Opening an order marks it, and it stays marked once closed, so the list shows which one was last looked at. */
  function toggle(reference: string) {
    open.value = open.value === reference ? undefined : reference
    marked.value = reference
  }

  return { asked, open, marked, toggle }
}
