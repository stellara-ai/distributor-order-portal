import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { type DayRange, type OrderSearch, queryOf, searchFrom, type SearchStatus } from '@core/orderSearch'
import { useFormat } from '@/shared/format'
import { useClientsQuery, useInvoiceExport, useOrderSearch, useRoutesQuery } from '../../data/queries'
import type { OfficeOrder } from '../../model'

/**
 * The office's order search as a screen needs it: the search kept in the page's address (beside
 * the view and the order last opened), its pages as one list, how many match, each filter on as a
 * chip, and the clients, locations and routes to filter by. Shared by the phone's list and the desk.
 */
export function useOrderFinder(today: () => string | undefined) {
  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()
  const format = useFormat()

  /** What the address holds besides the search: the view, and the order last opened. */
  const kept = () => Object.fromEntries(Object.entries(route.query).filter(([key]) => key === 'view' || key === 'order'))
  const search = computed(() => searchFrom(route.query))
  /** A search from any view lands on All, where finding happens. */
  function setSearch(next: OrderSearch) {
    void router.replace({ query: { ...kept(), view: 'all', ...queryOf(next) } })
  }
  function setWords(words: string) {
    const next: OrderSearch = { ...search.value }
    if (words) next.words = words
    else delete next.words
    setSearch(next)
  }
  const clearAll = () => setSearch({ statuses: [], sort: 'delivery', descending: true })

  const found = useOrderSearch(() => search.value, today)
  const orders = computed<OfficeOrder[]>(() => found.data.value?.pages.flatMap((page) => page.orders) ?? [])
  const matches = computed(() => found.data.value?.pages[0]?.matches)

  // Who and where to filter by. Someone who keeps neither clients nor routes still filters by status and day.
  const clientsRead = useClientsQuery()
  const routesRead = useRoutesQuery()
  const clients = computed(() => (clientsRead.data.value ?? []).map(({ id, name }) => ({ id, name })))
  const locations = computed(() => routesRead.data.value?.locations ?? [])
  const routes = computed(() => (routesRead.data.value?.routes ?? []).map(({ id, name }) => ({ id, name })))

  const rangeWords: Record<DayRange, () => string> = {
    today: () => t('office.find.ranges.today'),
    tomorrow: () => t('office.find.ranges.tomorrow'),
    thisWeek: () => t('office.find.ranges.thisWeek'),
    lastWeek: () => t('office.find.ranges.lastWeek'),
    thisMonth: () => t('office.find.ranges.thisMonth'),
    lastMonth: () => t('office.find.ranges.lastMonth'),
    custom: () => t('office.find.ranges.custom'),
  }
  const statusWords: Record<SearchStatus, () => string> = {
    sent: () => t('office.find.statuses.sent'),
    confirmed: () => t('office.find.statuses.confirmed'),
    delivered: () => t('office.find.statuses.delivered'),
    canceled: () => t('office.find.statuses.canceled'),
  }

  /** Each filter on, said in words, with the search it leaves when taken off. */
  const chips = computed(() => {
    const now = search.value
    const without = (change: (next: OrderSearch) => void) => {
      const next: OrderSearch = { ...now, statuses: [...now.statuses] }
      change(next)
      return next
    }
    const list: { label: string; without: OrderSearch }[] = []
    if (now.range) {
      const label = now.range === 'custom' ? (now.from && now.to ? `${format.day(now.from)} – ${format.day(now.to)}` : now.from ? t('office.find.fromDay', { day: format.day(now.from) }) : now.to ? t('office.find.untilDay', { day: format.day(now.to) }) : '') || rangeWords.custom() : rangeWords[now.range]()
      list.push({ label, without: without((next) => { delete next.range; delete next.from; delete next.to }) })
    }
    for (const status of now.statuses) list.push({ label: statusWords[status](), without: without((next) => (next.statuses = next.statuses.filter((item) => item !== status))) })
    const client = clients.value.find((item) => item.id === now.clientId)
    if (now.clientId) list.push({ label: client?.name ?? t('office.find.client'), without: without((next) => { delete next.clientId; delete next.locationId }) })
    const place = locations.value.find((item) => item.id === now.locationId)
    if (now.locationId) list.push({ label: place?.name ?? t('office.find.location'), without: without((next) => delete next.locationId) })
    const path = routes.value.find((item) => item.id === now.routeId)
    if (now.routeId) list.push({ label: path?.name ?? t('office.find.route'), without: without((next) => delete next.routeId) })
    return list
  })

  /** Something is asked: words or a filter. */
  const asking = computed(() => Boolean(search.value.words) || chips.value.length > 0)
  /** "Delivery day, newest first". */
  const sortLine = computed(() => {
    const { sort, descending } = search.value
    const names = { delivery: t('office.find.sorts.delivery'), sent: t('office.find.sorts.sent'), reference: t('office.find.sorts.reference'), client: t('office.find.sorts.client') }
    return t('office.find.sortLine', { sort: names[sort], direction: descending ? t('office.find.newest') : t('office.find.oldest') })
  })

  /** The next page as the end of the list comes into view: watch the returned element. */
  function loadsMoreAt(element: HTMLElement | undefined): (() => void) | undefined {
    if (!element) return undefined
    const watcher = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && found.hasNextPage.value && !found.isFetching.value) void found.fetchNextPage()
    })
    watcher.observe(element)
    return () => watcher.disconnect()
  }

  // Exporting the invoices of what is found: a spreadsheet or a ZIP of PDFs, saved by the browser.
  const exported = useInvoiceExport()
  const exporting = computed(() => (exported.isPending.value ? exported.variables.value?.kind : undefined))
  const exportNothing = computed(() => exported.data.value === 0)
  const exportFailed = computed(() => exported.isError.value)
  function exportInvoices(kind: 'sheet' | 'pdfs') {
    const day = today()
    if (exported.isPending.value || !day) return
    const words = {
      number: t('office.find.columns.number'), date: t('office.find.columns.date'), delivery: t('office.find.columns.delivery'), client: t('office.find.columns.client'),
      location: t('office.find.columns.location'), order: t('office.find.columns.order'), total: t('office.find.columns.total'), status: t('office.find.columns.status'),
      signed: t('office.find.columns.signed'), issued: t('office.find.columns.issued'), void: t('office.find.columns.void'), yes: t('office.find.columns.yes'), no: t('office.find.columns.no'),
    }
    exported.mutate({ kind, search: search.value, today: day, words })
  }

  return { exporting, exportNothing, exportFailed, exportInvoices, search, setSearch, setWords, clearAll, asking, sortLine, loadsMoreAt, found, orders, matches, chips, clients, locations, routes }
}
