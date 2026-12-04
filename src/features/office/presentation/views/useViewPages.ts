import { computed, type Ref, ref, watch } from 'vue'

import { isBuiltInView, rowViews } from '@core/viewBar'
import type { AppLocale } from '@/shared/i18n'
import type { OfficeOrder } from '../../model'
import { filterOrders, type InboxFilter, sortOrders } from '../components/inbox'
import type { useOffice } from './useOffice'
import type { useOrderFinder } from './useOrderFinder'
import type { useSavedViews } from './useSavedViews'

/**
 * The orders list swiped between the row's views, in the row's order: the bar, a view opened off it,
 * then All. A view built in is drawn from the orders at hand; All and saved views ask the server, so
 * only the one open has its list (the others show grey shapes until swiped to). While the list moves,
 * `drag` says where the finger is, for the row's pill, until the view swiped to is the one open.
 */
export function useViewPages(
  filter: Ref<InboxFilter>,
  locale: Ref<string>,
  office: ReturnType<typeof useOffice>,
  savedViews: ReturnType<typeof useSavedViews>,
  finder: ReturnType<typeof useOrderFinder>,
) {
  const current = computed(() => savedViews.chosen.value?.id ?? filter.value)
  const pages = computed(() => rowViews(savedViews.bar.value, current.value))
  const rows = computed(() => {
    const byPage = new Map<string, OfficeOrder[] | undefined>()
    for (const key of pages.value) {
      const today = office.today.value
      if (isBuiltInView(key)) byPage.set(key, sortOrders(filterOrders(office.all.value, key, today), { key: 'work', direction: 'asc' }, locale.value as AppLocale, today))
      else byPage.set(key, key === current.value ? finder.orders.value : undefined)
    }
    return byPage
  })

  const drag = ref<number>()
  let landing: string | undefined
  function landed() {
    landing = undefined
    drag.value = undefined
  }
  function select(key: string) {
    landing = key
    if (isBuiltInView(key)) filter.value = key
    else if (key !== 'all') savedViews.open(key)
    else if (savedViews.chosen.value) finder.clearAll()
    else filter.value = 'all'
    // In case the view never opens: the pill goes back to the one open.
    setTimeout(landed, 1000)
  }
  watch(current, (key) => key === landing && landed())
  /** A turn came to rest without a new view (pulled back): the pill goes back. */
  const turning = (moving: boolean) => !moving && setTimeout(() => landing === undefined && (drag.value = undefined), 0)

  return { current, pages, rows, drag, select, turning }
}
