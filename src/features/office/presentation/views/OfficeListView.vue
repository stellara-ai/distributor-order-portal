<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { OrderSearch } from '@core/orderSearch'
import AppIcon from '@/shared/AppIcon.vue'
import type { AppLocale } from '@/shared/i18n'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useDesk } from '@/shared/useDesk'
import BatchSummary from '../components/BatchSummary.vue'
import InboxFilters from '../components/InboxFilters.vue'
import OrderFilterSheet from '../components/OrderFilterSheet.vue'
import OrderFindDrawer from '../components/OrderFindDrawer.vue'
import OrderRows from '../components/OrderRows.vue'
import { filterIn, filterOrders, type InboxFilter, sortOrders } from '../components/inbox'
import OfficeLayout from './OfficeLayout.vue'
import { useOffice } from './useOffice'
import { useOrderFinder } from './useOrderFinder'

/**
 * The office's orders on a phone. Ready, Review and Invoiced are the day's work, in the order of
 * work; All finds any order the business ever had, on the server, a page at a time. Finding is one
 * model: Search and Filters sit in the top bar on every view and lead to All with what was asked.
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
  set: (view) => void router.replace({ query: { ...route.query, view } }),
})
/** The order last opened from here, kept in the address so going back shows it chosen. */
const lastOpened = computed(() => (typeof route.query.order === 'string' ? route.query.order : undefined))

const orderLink = (reference: string) => ({ name: 'office-order', params: { reference }, query: { view: filter.value } })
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
    document.querySelector(`[data-reference="${CSS.escape(reference)}"]`)?.scrollIntoView({ block: 'center' })
  },
  { immediate: true },
)

const finder = useOrderFinder(() => office.today.value)
const filterSheet = useTemplateRef('filterSheet')
const findDrawer = useTemplateRef('findDrawer')
const searching = computed(() => filter.value === 'all')

/** A search from any view lands on All, where finding happens. */
function search(next: OrderSearch) {
  finder.setSearch(next)
  if (!searching.value) void router.replace({ query: { ...route.query, view: 'all' } })
}
function setWords(words: string) {
  const next: OrderSearch = { ...finder.search.value }
  if (words) next.words = words
  else delete next.words
  search(next)
}
const asking = computed(() => Boolean(finder.search.value.words) || finder.chips.value.length > 0)
const clearAll = () => search({ statuses: [], sort: 'delivery', descending: true })

const sortWords = computed(() => {
  const { sort, descending } = finder.search.value
  const names = { delivery: t('office.find.sorts.delivery'), sent: t('office.find.sorts.sent'), reference: t('office.find.sorts.reference'), client: t('office.find.sorts.client') }
  return t('office.find.sortLine', { sort: names[sort], direction: descending ? t('office.find.newest') : t('office.find.oldest') })
})

// The next page loads as the end of the list comes into view.
const end = ref<HTMLElement>()
let watcher: IntersectionObserver | undefined
watch(end, (element) => {
  watcher?.disconnect()
  if (!element) return
  watcher = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting && finder.found.hasNextPage.value && !finder.found.isFetching.value) void finder.found.fetchNextPage()
  })
  watcher.observe(element)
})
onScopeDispose(() => watcher?.disconnect())

const workView = computed(() =>
  sortOrders(filterOrders(office.all.value, filter.value, office.today.value), { key: 'work', direction: 'asc' }, locale.value as AppLocale, office.today.value),
)
const view = computed(() => (searching.value ? finder.orders.value : workView.value))

/** The title says the view: "Ready", "Review", "Invoiced", or "All orders". */
const title = computed(() =>
  ({ ready: t('office.filters.ready'), needsLook: t('office.filters.needsLook'), confirmed: t('office.filters.confirmed'), all: t('office.allOrders') })[filter.value],
)
const icon = 'pressable relative flex size-11 items-center justify-center rounded-full text-ink active:bg-tap'
</script>

<template>
  <OfficeLayout :title="title" :back="{ name: 'office-inbox' }">
    <template #actions>
      <button type="button" :class="icon" :aria-label="t('office.find.search')" aria-haspopup="dialog" @click="findDrawer?.open()">
        <AppIcon name="search" :size="22" />
      </button>
      <button type="button" :class="icon" :aria-label="finder.chips.value.length > 0 ? t('office.find.filtersOn', { n: finder.chips.value.length }) : t('office.find.filters')" aria-haspopup="dialog" @click="filterSheet?.open(finder.search.value)">
        <AppIcon name="filter" :size="22" />
        <span v-if="searching && finder.chips.value.length > 0" class="tabular absolute top-1 right-1 flex min-w-4.5 items-center justify-center rounded-full bg-brand px-1 text-[0.6875rem] leading-4.5 font-bold text-on-brand" aria-hidden="true">{{ finder.chips.value.length }}</span>
      </button>
    </template>
    <div class="px-4 pt-4 pb-2 max-sm:px-2">
      <InboxFilters v-model="filter" :orders="office.all.value" :today="office.today.value" />
      <!-- What is asked, only when something is: the words and each filter, a tap takes it off. -->
      <div v-if="searching && asking" class="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] max-sm:-mx-2 max-sm:px-2">
        <button v-if="finder.search.value.words" type="button" class="pressable flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-chosen px-3 text-sm font-normal text-brand-text active:bg-tap" :aria-label="t('office.find.remove', { filter: finder.search.value.words })" @click="setWords('')">
          {{ t('office.find.wordsChip', { words: finder.search.value.words }) }}<AppIcon name="close" :size="16" />
        </button>
        <button v-for="chip in finder.chips.value" :key="chip.label" type="button" class="pressable flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-chosen px-3 text-sm font-normal whitespace-nowrap text-brand-text active:bg-tap" :aria-label="t('office.find.remove', { filter: chip.label })" @click="search(chip.without)">
          {{ chip.label }}<AppIcon name="close" :size="16" />
        </button>
      </div>
      <p v-if="searching && finder.matches.value !== undefined" class="tabular mt-2 px-1 text-sm text-muted" aria-live="polite">{{ t('office.find.matches', finder.matches.value) }}{{ t('order.summary.separator') }}{{ sortWords }}</p>
    </div>
    <AsyncRegion class="px-4 max-sm:px-2" :region="office.region.value" shape="cards" @retry="office.retry">
      <div v-if="view.length === 0 && !(searching && finder.found.isPending.value)" class="py-10 text-center">
        <p class="text-muted [overflow-wrap:anywhere]" role="status">
          {{ !searching ? t('office.emptyFilter') : finder.search.value.words ? t('order.noMatches', { query: finder.search.value.words }) : asking ? t('office.find.noMatchFiltered') : t('office.find.emptySearch') }}
        </p>
        <button v-if="searching && asking" type="button" class="pressable mt-3 min-h-11 rounded-lg px-4 font-semibold text-brand-text active:bg-tap" @click="clearAll">{{ t('office.find.clearFilters') }}</button>
      </div>
      <OrderRows
        v-else
        class="mb-6"
        :orders="view"
        :today="office.today.value"
        :delivery-label="office.deliveryLabel"
        :href="href"
        :chosen="lastOpened"
        :one-client="searching && Boolean(finder.search.value.clientId)"
        @open="openOrder"
      />
      <div v-if="searching" ref="end" class="py-4 text-center text-sm text-muted">{{ finder.found.isFetchingNextPage.value ? t('office.find.loadMore') : '' }}</div>

      <!-- Under Ready, "Confirm all" comes after the last order: reaching it means passing every order it will confirm. -->
      <div v-if="office.may.value.invoice && filter === 'ready' && view.length > 1" class="pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
        <BatchSummary id="confirm-all" class="mb-2 justify-center" :orders="view" />
        <AsyncButton
          aria-describedby="confirm-all"
          class="raised pressable flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-5 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
          :busy="office.confirmingMany.value"
          :disabled="!office.online.value"
          :label="t('office.confirmAll', view.length)"
          :busy-label="t('office.confirming')"
          @click="office.confirmMany(view.map((order) => order.reference))"
        />
      </div>
    </AsyncRegion>
    <OrderFilterSheet ref="filterSheet" :today="office.today.value ?? ''" :clients="finder.clients.value" :locations="finder.locations.value" :routes="finder.routes.value" @apply="search" />
    <OrderFindDrawer
      ref="findDrawer"
      :words="finder.search.value.words"
      :orders="finder.orders.value"
      :matches="finder.search.value.words ? finder.matches.value : undefined"
      :searching="finder.found.isFetching.value"
      :today="office.today.value"
      :delivery-label="office.deliveryLabel"
      :href="href"
      @words="setWords"
      @open="openOrder"
    />
  </OfficeLayout>
</template>
