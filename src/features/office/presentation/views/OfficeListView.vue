<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { queryOf, searchFrom } from '@core/orderSearch'
import BarTools, { type BarTool } from '@/shared/BarTools.vue'
import type { AppLocale } from '@/shared/i18n'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import SkeletonShapes from '@/shared/SkeletonShapes.vue'
import SwipePager from '@/shared/SwipePager.vue'
import { useDesk } from '@/shared/useDesk'
import InvoiceAllBlock from '../components/InvoiceAllBlock.vue'
import ExportSheet from '@/shared/ExportSheet.vue'
import FindChips from '@/shared/FindChips.vue'
import InboxFilters from '../components/InboxFilters.vue'
import OrderFilterSheet from '@/shared/OrderFilterSheet.vue'
import MoreFilters from '../components/MoreFilters.vue'
import OrderFindDrawer from '../components/OrderFindDrawer.vue'
import SaveViewSheet from '../components/SaveViewSheet.vue'
import ViewsSheet from '../components/ViewsSheet.vue'
import OrderRows from '../components/OrderRows.vue'
import { filterIn, filterOrders, type InboxFilter, sortOrders } from '../components/inbox'
import OfficeLayout from './OfficeLayout.vue'
import { useOffice } from './useOffice'
import { useOrderFinder } from './useOrderFinder'
import { useSavedViews } from './useSavedViews'
import { useViewActions } from './useViewActions'
import { useExporting } from './useExporting'
import { useViewPages } from './useViewPages'
import ActionFind from './ActionFind.vue'
import ActionSearch from './ActionSearch.vue'

/**
 * The office's orders on a phone. Ready, Review and Invoiced are the day's work, in the order of
 * work; All finds any order the business ever had, on the server, a page at a time. Finding is one
 * model: Search and Filters sit in the bar (at the bottom on a phone) on every view and lead to All with what was asked.
 * What is on shows as chips under the views only when something is; the list starts right under
 * them otherwise. A desk shows the table.
 */
const { t, locale } = useI18n()
const router = useRouter()
const route = useRoute()
const office = useOffice()
const desk = useDesk()

watch(desk, (wide) => wide && router.replace({ name: 'office-inbox' }), { immediate: true })

// The view lives in the address: All unless a link names one (the queue's "4 ready to confirm" opens Ready),
// and going back from an order, or reloading, returns to the view it was opened from.
const filter = computed<InboxFilter>({
  get: () => filterIn(route.query) ?? 'all',
  set: (view) => savedViews.show(view),
})
/** The order last opened from here, kept in the address so going back shows it chosen. */
const lastOpened = computed(() => (typeof route.query.order === 'string' ? route.query.order : undefined))

const orderLink = (reference: string) => ({ name: 'office-order', params: { reference }, query: { view: filter.value, ...(searching.value ? queryOf(finder.search.value) : {}) } })
const href = (reference: string) => router.resolve(orderLink(reference)).href

/** Notes the order on this page's address first, then opens it, so the way back leads to it. */
async function openOrder(reference: string) {
  await router.replace({ query: { ...route.query, order: reference } })
  await router.push(orderLink(reference))
}

// Back on the list, the order last opened is brought into view.
watch(
  () => (office.loading.value ? undefined : lastOpened.value),
  async (reference) => {
    if (!reference) return
    await nextTick()
    document.querySelector(`[data-current-page] [data-reference="${CSS.escape(reference)}"]`)?.scrollIntoView({ block: 'center' })
  },
  { immediate: true },
)

const finder = useOrderFinder(() => office.today.value, () => (savedViews.chosen.value ? searchFrom(savedViews.chosen.value.search) : undefined))
const filterSheet = useTemplateRef('filterSheet')

// Saved views: the person's bar on the row, every view in the Views menu; the search on screen can be kept as one.
const savedViews = useSavedViews(() => finder.search.value)
const viewSheet = useTemplateRef('viewSheet')
const viewsMenu = useTemplateRef('viewsMenu')
const openFromMenu = (key: string) => savedViews.openKey(key, (view) => (filter.value = view))
/** Changing one of the person's own views, from the menu: the menu goes, the view's sheet comes. */
const { viewAction, openViewSheet, editFromMenu, mayUpdate, update: updateView, updateError } = useViewActions(savedViews, finder, () => viewSheet.value, () => viewsMenu.value)
const findDrawer = useTemplateRef('findDrawer')
const exportSheet = useTemplateRef('exportSheet')
// Export on every view: what its search finds, or the orders it lists.
const exporting = useExporting(() => office.today.value)
function openExport() {
  exporting.clear()
  exportSheet.value?.open()
}
const searching = computed(() => filter.value === 'all')

const search = finder.setSearch
const setWords = finder.setWords
const asking = finder.asking
const clearAll = finder.clearAll
const sortWords = finder.sortLine

// The next page loads as the end of the list comes into view.
const end = ref<HTMLElement>()
let stopLoading: (() => void) | undefined
watch(end, (element) => {
  stopLoading?.()
  stopLoading = finder.loadsMoreAt(element)
})
onScopeDispose(() => stopLoading?.())

const workView = computed(() =>
  sortOrders(filterOrders(office.all.value, filter.value, office.today.value), { key: 'work', direction: 'asc' }, locale.value as AppLocale, office.today.value),
)

const swipe = useViewPages(filter, locale, office, savedViews, finder)
const readyRows = computed(() => swipe.rows.value.get('ready') ?? [])

/** The title says the view: "Ready", "Review", "Invoiced", "Unpaid", or "All orders". */
const title = computed(() =>
  ({ ready: t('office.filters.ready'), needsLook: t('office.filters.needsLook'), confirmed: t('office.filters.confirmed'), unpaid: t('office.filters.unpaid'), all: t('office.allOrders') })[filter.value],
)
/** Search leads, in its place; filters (with how many are on) and export are under Actions, as every screen's bar. */
const searchTool = computed<BarTool>(() => ({ key: 'search', priority: 1, icon: 'search', word: t('barWords.search'), label: t('find.search') }))
const listTools = computed<BarTool[]>(() => [
  { key: 'filters', priority: 2, icon: 'filter', word: t('barWords.filters'), label: finder.filterCount.value > 0 ? t('find.filtersOn', { n: finder.filterCount.value }) : t('find.filters'), ...(searching.value && finder.filterCount.value > 0 ? { badge: finder.filterCount.value } : {}) },
  { key: 'export', priority: 3, icon: 'download', word: t('barWords.export'), label: t('find.export') },
])
function pickTool(key: string) {
  if (key === 'search') findDrawer.value?.open()
  else if (key === 'filters') filterSheet.value?.open(finder.search.value)
  else openExport()
}
</script>

<template>
  <OfficeLayout :title="title" title-hidden toolbar :back="{ name: 'office-inbox' }">
    <template #actions>
      <BarTools :lead="searchTool" :tools="listTools" :title="title" @use="pickTool">
        <template #search="{ close }"><ActionSearch @done="close" /></template>
        <template #beside><ActionFind /></template>
      </BarTools>
    </template>
    <div class="px-4 pt-4 pb-2 max-sm:px-2">
      <InboxFilters v-model="filter" :orders="office.all.value" :today="office.today.value" :bar="savedViews.bar.value" :saved="savedViews.views.value" :saved-chosen="savedViews.chosen.value?.id" @open-saved="savedViews.open" @leave-saved="finder.leave" @views="viewsMenu?.open()" :drag="swipe.drag.value" />
      <FindChips
        v-if="searching"
        class="mt-3"
        :words="finder.search.value.words"
        :chips="finder.chips.value"
        :matches="finder.matches.value"
        :sort-line="sortWords"
        :view="viewAction"
        :base="finder.baseLine.value"
        :update="mayUpdate"
        :update-error="updateError"
        :updating="savedViews.busy.value"
        @update="updateView"
        @view="openViewSheet"
        @change="search"
        @clear-words="setWords('')"
      />
    </div>
    <AsyncRegion class="px-3 max-sm:px-1" :region="office.region.value" shape="cards" @retry="office.retry">
      <SwipePager :items="swipe.pages.value" :key-of="(key) => key" :current="swipe.current.value" placeholder="cards" @change="swipe.select" @turning="swipe.turning" @progress="(at) => (swipe.drag.value = at)">
        <template #default="{ item, active }">
          <div :data-current-page="active || undefined">
            <SkeletonShapes v-if="swipe.rows.value.get(item) === undefined" shape="cards" />
            <div v-else-if="swipe.rows.value.get(item)?.length === 0 && !(active && searching && finder.found.isPending.value)" class="py-10 text-center">
              <p class="text-muted [overflow-wrap:anywhere]" role="status">
                {{ !(active && searching) ? t('office.emptyFilter') : finder.search.value.words ? t('order.noMatches', { query: finder.search.value.words }) : asking ? t('find.noMatchFiltered') : t('find.emptySearch') }}
              </p>
              <button v-if="active && searching && asking" type="button" class="pressable mt-3 min-h-11 rounded-lg px-4 font-semibold text-brand-text active:bg-tap" @click="clearAll">{{ t('find.clearFilters') }}</button>
            </div>
            <OrderRows
              v-else
              class="mb-6"
              :orders="swipe.rows.value.get(item) ?? []"
              :today="office.today.value"
              :delivery-label="office.deliveryLabel"
              :href="href"
              :chosen="lastOpened"
              :one-client="active && searching && Boolean(finder.search.value.clientId)"
              :hide-invoice="item === 'ready'"
              @open="openOrder"
            />
            <div v-if="active && searching" ref="end" class="py-4 text-center text-sm text-muted">{{ finder.found.isFetchingNextPage.value ? t('find.loadMore') : '' }}</div>

            <InvoiceAllBlock
              v-if="item === 'ready' && office.may.value.invoice && readyRows.length > 1"
              :orders="readyRows"
              :busy="office.confirmingMany.value"
              :offline="!office.online.value"
              @confirm="office.confirmMany(readyRows.map((order) => order.reference))"
            />
          </div>
        </template>
      </SwipePager>
    </AsyncRegion>
    <OrderFilterSheet ref="filterSheet" :today="office.today.value ?? ''" :clients="finder.clients.value" :locations="finder.locations.value" :routes="finder.routes.value" @apply="search">
      <template #more="{ search: draft, change }"><MoreFilters :search="draft" :has-words="finder.hasWords" :payment-words="finder.paymentWords" @change="change" /></template>
    </OrderFilterSheet>
    <ExportSheet ref="exportSheet" :busy="exporting.busy.value" :nothing="exporting.nothing.value" :failed="exporting.failed.value" :invoices="office.may.value.invoice" @export="(kind) => exporting.run(kind, exporting.targetOf(filter, finder.search.value, workView))" />
    <ViewsSheet
      ref="viewsMenu"
      :bar="savedViews.bar.value"
      :views="savedViews.views.value"
      :chosen="savedViews.chosen.value?.id ?? (filter === 'all' ? undefined : filter)"
      :error="savedViews.barError.value"
      @open="openFromMenu"
      @set-bar="savedViews.setBar"
      @edit="editFromMenu"
    />
    <SaveViewSheet
      ref="viewSheet"
      :busy="savedViews.busy.value"
      :error="savedViews.error.value"
      @save="(change) => savedViews.save(change, () => viewSheet?.close())"
      @remove="(id) => savedViews.remove(id, () => viewSheet?.close())"
    />
    <OrderFindDrawer
      ref="findDrawer"
      :suggest="finder.suggest"
      @pick="finder.pick"
    />
  </OfficeLayout>
</template>
