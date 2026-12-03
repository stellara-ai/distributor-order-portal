import { computed, type Ref } from 'vue'

import type { SplitHistory } from './history'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { IsoDate } from '@core/ordering'
import { type DayRange, matchesSearch, type OrderSearch, queryOf, searchFrom, type SearchStatus } from '@core/orderSearch'
import { useFormat } from '@/shared/format'
import type { PastOrder } from '../../model'

/**
 * A customer's search of their location's orders, on their own device (a location's orders are
 * few): words (number or product), delivery days and status, kept in the page's address. While
 * something is asked, the orders found show by month, newest first, in place of the two tabs.
 */
export function useHistorySearch(orders: Ref<readonly PastOrder[]>, today: Ref<IsoDate | undefined>) {
  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()
  const format = useFormat()

  const search = computed(() => searchFrom(route.query))
  function setSearch(next: OrderSearch) {
    const kept = Object.fromEntries(Object.entries(route.query).filter(([key]) => key === 'view'))
    void router.replace({ query: { ...kept, ...queryOf(next) } })
  }
  const asking = computed(() => Boolean(search.value.words) || Boolean(search.value.range) || search.value.statuses.length > 0)

  const found = computed(() =>
    today.value && asking.value
      ? orders.value.filter((order) => matchesSearch(order, search.value, today.value as IsoDate)).sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate) || b.reference.localeCompare(a.reference))
      : [],
  )
  /** By month of delivery, newest first. */
  const groups = computed(() => {
    const months = new Map<string, PastOrder[]>()
    for (const order of found.value) months.set(order.deliveryDate.slice(0, 7), [...(months.get(order.deliveryDate.slice(0, 7)) ?? []), order])
    return [...months.entries()].map(([month, list]) => ({ key: month, heading: format.month(month), orders: list }))
  })

  const rangeWords: Record<DayRange, () => string> = {
    today: () => t('find.ranges.today'),
    tomorrow: () => t('find.ranges.tomorrow'),
    thisWeek: () => t('find.ranges.thisWeek'),
    lastWeek: () => t('find.ranges.lastWeek'),
    thisMonth: () => t('find.ranges.thisMonth'),
    lastMonth: () => t('find.ranges.lastMonth'),
    custom: () => t('find.ranges.custom'),
  }
  const statusWords: Record<SearchStatus, () => string> = {
    sent: () => t('find.statuses.sentCustomer'),
    confirmed: () => t('find.statuses.confirmed'),
    delivered: () => t('find.statuses.delivered'),
    canceled: () => t('find.statuses.canceled'),
  }
  /** Each filter on, said in words, with the search it leaves when taken off. */
  const chips = computed(() => {
    const now = search.value
    const list: { label: string; without: OrderSearch }[] = []
    if (now.range) {
      const label =
        now.range !== 'custom' ? rangeWords[now.range]()
        : now.from && now.to ? `${format.day(now.from)} – ${format.day(now.to)}`
        : now.from ? t('find.fromDay', { day: format.day(now.from) })
        : now.to ? t('find.untilDay', { day: format.day(now.to) })
        : rangeWords.custom()
      const without: OrderSearch = { ...now, statuses: [...now.statuses] }
      delete without.range
      delete without.from
      delete without.to
      delete without.dateOf
      list.push({ label: now.dateOf ? t('find.dateOfChip', { kind: (now.dateOf === 'ordered' ? t('find.dateKinds.ordered') : t('find.dateKinds.invoiced')), days: label }) : label, without })
    }
    for (const status of now.statuses) list.push({ label: statusWords[status](), without: { ...now, statuses: now.statuses.filter((item) => item !== status) } })
    return list
  })
  function clearWords() {
    const next: OrderSearch = { ...search.value }
    delete next.words
    setSearch(next)
  }
  const sortLine = computed(() => t('find.sortLine', { sort: t('find.sorts.delivery'), direction: t('find.newest') }))

  const clear = () => setSearch({ statuses: [], sort: 'delivery', descending: true })
  /** Everything the search bar shows, in one. */
  const bar = computed(() => ({ asking: asking.value, words: search.value.words, chips: chips.value, matches: found.value.length, sortLine: sortLine.value }))

  /** The list's groups: what a search found, by month; else the tab's, by day while coming and by month afterwards. */
  const shown = (split: Ref<SplitHistory | undefined>, view: Ref<'upcoming' | 'past'>) =>
    computed(() =>
      asking.value ? groups.value
      : view.value === 'upcoming' ? (split.value?.upcomingDays ?? []).map((group) => ({ key: group.day, heading: format.day(group.day), orders: group.orders }))
      : (split.value?.pastMonths ?? []).map((group) => ({ key: group.month, heading: format.month(group.month), orders: group.orders })),
    )

  return { search, setSearch, asking, found, groups, chips, clearWords, clear, sortLine, bar, shown }
}
