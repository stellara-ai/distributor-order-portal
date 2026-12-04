import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { type DayRange, type OrderSearch, queryOf, searchFrom, type SearchHas, type SearchStatus, type Suggestion, suggestionsFor, withSuggestion } from '@core/orderSearch'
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
    today: () => t('find.ranges.today'),
    tomorrow: () => t('find.ranges.tomorrow'),
    thisWeek: () => t('find.ranges.thisWeek'),
    lastWeek: () => t('find.ranges.lastWeek'),
    thisMonth: () => t('find.ranges.thisMonth'),
    lastMonth: () => t('find.ranges.lastMonth'),
    custom: () => t('find.ranges.custom'),
  }
  const statusWords: Record<SearchStatus, () => string> = {
    sent: () => t('find.statuses.sent'),
    confirmed: () => t('find.statuses.confirmed'),
    delivered: () => t('find.statuses.delivered'),
    canceled: () => t('find.statuses.canceled'),
  }

  const hasWords: Record<SearchHas, () => string> = {
    noPrice: () => t('office.flags.unpriced'),
    request: () => t('office.flags.request'),
    note: () => t('office.flags.note'),
    changed: () => t('office.flags.changed'),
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
    if (now.orderNumber) list.push({ label: t('find.orderChip', { number: now.orderNumber }), without: without((next) => delete next.orderNumber) })
    if (now.invoiceNumber) list.push({ label: t('find.invoiceChip', { number: now.invoiceNumber }), without: without((next) => delete next.invoiceNumber) })
    if (now.range) {
      const label = now.range === 'custom' ? (now.from && now.to ? `${format.day(now.from)} – ${format.day(now.to)}` : now.from ? t('find.fromDay', { day: format.day(now.from) }) : now.to ? t('find.untilDay', { day: format.day(now.to) }) : '') || rangeWords.custom() : rangeWords[now.range]()
      const said = now.dateOf ? t('find.dateOfChip', { kind: (now.dateOf === 'ordered' ? t('find.dateKinds.ordered') : t('find.dateKinds.invoiced')), days: label }) : label
      list.push({ label: said, without: without((next) => { delete next.range; delete next.from; delete next.to; delete next.dateOf }) })
    }
    for (const status of now.statuses) list.push({ label: statusWords[status](), without: without((next) => (next.statuses = next.statuses.filter((item) => item !== status))) })
    const client = clients.value.find((item) => item.id === now.clientId)
    if (now.clientId) list.push({ label: client?.name ?? t('find.client'), without: without((next) => { delete next.clientId; delete next.locationId }) })
    const place = locations.value.find((item) => item.id === now.locationId)
    if (now.locationId) list.push({ label: place?.name ?? t('find.location'), without: without((next) => delete next.locationId) })
    const path = routes.value.find((item) => item.id === now.routeId)
    if (now.routeId) list.push({ label: path?.name ?? t('find.route'), without: without((next) => delete next.routeId) })
    // More filters, each as said in the sheet.
    const { invoiceFrom: from, invoiceTo: to, totalMin: min, totalMax: max } = now
    if (from !== undefined || to !== undefined) {
      const label = from !== undefined && to !== undefined ? t('find.more.invoicesBetween', { from, to }) : from !== undefined ? t('find.more.invoicesFrom', { from }) : t('find.more.invoicesTo', { to })
      list.push({ label, without: without((next) => { delete next.invoiceFrom; delete next.invoiceTo }) })
    }
    if (min !== undefined || max !== undefined) {
      const label = min !== undefined && max !== undefined ? t('find.more.totalBetween', { min: format.money(min), max: format.money(max) }) : min !== undefined ? t('find.more.totalMin', { min: format.money(min) }) : t('find.more.totalMax', { max: format.money(max ?? 0) })
      list.push({ label, without: without((next) => { delete next.totalMin; delete next.totalMax }) })
    }
    if (now.product) list.push({ label: t('find.more.productChip', { product: now.product }), without: without((next) => delete next.product) })
    if (now.sentBy) list.push({ label: t('find.more.sentByChip', { name: now.sentBy }), without: without((next) => delete next.sentBy) })
    for (const item of now.has ?? []) list.push({ label: hasWords[item](), without: without((next) => (next.has = (next.has ?? []).filter((other) => other !== item))) })
    return list
  })

  /** How many filters are on, for the Filters badge: the numbers picked are a search, as the words are. */
  const filterCount = computed(() => chips.value.length - (search.value.orderNumber ? 1 : 0) - (search.value.invoiceNumber ? 1 : 0))

  /** What the typed text may mean, to pick from: an order or invoice number, a client, a location, or the words. */
  const suggest = (typed: string): Suggestion[] => suggestionsFor(typed, { clients: clients.value, locations: locations.value })
  /** The search with a suggestion picked; from any view, it lands on All. */
  const pick = (picked: Suggestion) => setSearch(withSuggestion(search.value, picked))

  /** Something is asked: words or a filter. */
  const asking = computed(() => Boolean(search.value.words) || chips.value.length > 0)
  /** "Delivery day, newest first". */
  const sortLine = computed(() => {
    const { sort, descending } = search.value
    const names = { delivery: t('find.sorts.delivery'), sent: t('find.sorts.sent'), reference: t('find.sorts.reference'), client: t('find.sorts.client') }
    return t('find.sortLine', { sort: names[sort], direction: descending ? t('find.newest') : t('find.oldest') })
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
      number: t('find.columns.number'), date: t('find.columns.date'), delivery: t('find.columns.delivery'), client: t('find.columns.client'),
      location: t('find.columns.location'), order: t('find.columns.order'), total: t('find.columns.total'), status: t('find.columns.status'),
      signed: t('find.columns.signed'), issued: t('find.columns.issued'), void: t('find.columns.void'), yes: t('find.columns.yes'), no: t('find.columns.no'),
    }
    exported.mutate({ kind, search: search.value, today: day, words })
  }

  return { hasWords, suggest, pick, filterCount, exporting, exportNothing, exportFailed, exportInvoices, search, setSearch, setWords, clearAll, asking, sortLine, loadsMoreAt, found, orders, matches, chips, clients, locations, routes }
}
