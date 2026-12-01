import { computed, nextTick, type Ref, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { useDesk } from '@/shared/useDesk'
import { useOrderPlaceQuery } from '../../data/queries'
import type { PastOrder } from '../../model'

/**
 * The order "Your orders" was opened for, named in its address, such as by "See order"
 * on Review or a notification. A phone or tablet opens it in place and marks it until another is
 * opened; a desk shows it in its panel. Any screen brings it into view, once it has loaded. An
 * order at another of the person's locations switches to that location first; one at none of
 * theirs is `missing`, so the screen says so instead of doing nothing.
 */
export function useAskedOrder({ orders, today, showOlder, loaded, locationId, setLocation }: {
  orders: Ref<PastOrder[]>
  today: Ref<string | undefined>
  showOlder: Ref<boolean>
  /** This location's orders have arrived. */
  loaded: Ref<boolean>
  locationId: Ref<string | undefined>
  setLocation: (id: string) => void
}) {
  const route = useRoute()
  const desk = useDesk()
  const reference = computed(() => (typeof route.query.order === 'string' ? route.query.order : undefined))
  const asked = computed(() => orders.value.find((item) => item.reference === reference.value))

  // Not among this location's orders: which of the person's locations has it.
  const elsewhere = useOrderPlaceQuery(computed(() => (reference.value && loaded.value && !asked.value ? reference.value : undefined)))
  watch(
    () => elsewhere.data.value,
    (place) => {
      if (place && place !== locationId.value) setLocation(place)
    },
  )
  const missing = computed(() => (reference.value && loaded.value && !asked.value && (elsewhere.data.value === null || elsewhere.data.value === locationId.value) ? reference.value : undefined))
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

  return { asked, open, marked, toggle, missing }
}

/**
 * On a phone, the order open (`drawerOrder`) and the one its panel shows (`shownOrder`): the same,
 * except while the panel slides away, when it still shows the last one, so it is not taken off the
 * screen mid-slide. The panel's order changes only when another is opened.
 */
export function useStillShown(orders: Ref<PastOrder[]>, open: Ref<string | undefined>) {
  const drawerOrder = computed(() => orders.value.find((item) => item.reference === open.value))
  const reference = ref<string>()
  watch(
    drawerOrder,
    (past) => {
      if (past) reference.value = past.reference
    },
    { immediate: true },
  )
  return { drawerOrder, shownOrder: computed(() => orders.value.find((item) => item.reference === reference.value)) }
}
