<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import { displayCase } from '@/shared/productName'
import { closeMatches, matchesSearch, matchesWordStart } from '@/shared/productSearch'
import SearchField from '@/shared/SearchField.vue'
import { useDesk } from '@/shared/useDesk'
import CategoryChips from '../components/CategoryChips.vue'
import CategoryRail from '../components/CategoryRail.vue'
import ColumnHeader from '../components/ColumnHeader.vue'
import { useRegion } from '@/shared/region'
import RegionNotice from '@/shared/RegionNotice.vue'
import ListStatus from '../components/ListStatus.vue'
import NotListed from '../components/NotListed.vue'
import RequestBanner from '../components/RequestBanner.vue'
import OrderLayout from './OrderLayout.vue'
import LookSwitch from '../components/LookSwitch.vue'
import ProductGroups from './ProductGroups.vue'
import SearchMiss from './SearchMiss.vue'
import ViewSwitch from '../components/ViewSwitch.vue'
import FavoritesArea from './FavoritesArea.vue'
import RequestsSection from './RequestsSection.vue'
import { useFavorites } from './useFavorites'
import { groupByCategory } from './search'
import { useSendState } from './sendState'
import { useHeldNote } from './changeOrder'
import { useListFilter } from './useListFilter'
import { useOrder } from './useOrder'
import { usePictureView } from './usePictureView'
import { useReload } from './useReload'
import { usePreferencesStore } from '@/shared/preferences'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const order = useOrder()
const retry = useReload()
const sendState = useSendState(order)
const heldNote = useHeldNote(order)
const { offered, pictures, look } = usePictureView(order)
const favorites = useFavorites(order)
const preferences = usePreferencesStore()
/** The tabs show where the business lets this client's people keep favorites. */
const tabs = computed(() => order.features.value.favorites)

const { query, category } = useListFilter()
const editing = ref<string>()
/** The request just added, while it can be taken back. */
const requested = ref<{ id: string; text: string }>()
const input = useTemplateRef('input')

const trimmed = computed(() => query.value.trim())

/** Every category with a product found, whichever is chosen: the chips stay put while one is. */
const groups = computed(() => {
  const catalog = order.catalog.data.value
  if (!catalog) return []
  return groupByCategory(found.value, catalog.categories, locale.value as AppLocale)
})
const shown = computed(() => (category.value ? groups.value.filter((group) => group.category.id === category.value) : groups.value))
/**
 * Not searching and no category chosen: the location's usual products first, then the rest of the
 * catalog (owner, 2026-12-11). Searching, or in a category, it is one list of every product.
 */
const desk = useDesk()
/** How many products Your usual shows, for its heading on a desk. */
const usualCount = computed(() => usualGroups.value.reduce((sum, group) => sum + group.products.length, 0))
const split = computed(() => trimmed.value === '' && !category.value && hasUsual.value)
const usualGroups = computed(() => groups.value.map((group) => ({ ...group, products: group.products.filter((product) => order.usualQuantities.value.has(product.id)) })).filter((group) => group.products.length > 0))
const otherGroups = computed(() => groups.value.map((group) => ({ ...group, products: group.products.filter((product) => !order.usualQuantities.value.has(product.id)) })).filter((group) => group.products.length > 0))
const chips = computed(() => {
  const catalog = order.catalog.data.value
  if (!catalog) return []
  const ids = new Set(groups.value.map((group) => group.category.id))
  if (category.value) ids.add(category.value)
  return catalog.categories.filter((item) => ids.has(item.id)).map((item) => ({ id: item.id, name: item.name[locale.value as AppLocale] }))
})
/** The words match products, only none in the chosen category. */
const noneInCategory = computed(() => category.value !== undefined && shown.value.length === 0 && found.value.length > 0)
const chosenName = computed(() => chips.value.find((chip) => chip.id === category.value)?.name ?? '')
// A link to a category the business has since removed shows them all.
watch(
  () => order.catalog.data.value,
  (catalog) => {
    if (catalog && category.value && !catalog.categories.some((item) => item.id === category.value)) category.value = undefined
  },
  { immediate: true },
)
const found = computed(() => order.products.value.filter((product) => matchesSearch(product, query.value)))

const noMatches = computed(() => trimmed.value !== '' && found.value.length === 0)
/** Found only inside other words ("mana" in "romana"): what was typed may still be a typo. */
const insideOnly = computed(() => found.value.length > 0 && !found.value.some((product) => matchesWordStart(product, trimmed.value)))
/** A typo must not become a request the office has to read and price: the products it may have meant come first. */
const meant = computed(() => (noMatches.value || insideOnly.value ? closeMatches(order.products.value.filter((product) => !found.value.includes(product)), trimmed.value) : []))
const format = useFormat()
const suggestions = computed(() =>
  meant.value.map((product) => ({
    id: product.id,
    name: displayCase(product.name[locale.value as AppLocale]),
    unit: displayCase(product.unit[locale.value as AppLocale]),
    price: product.unitPrice === null ? t('order.noPrice') : format.money(product.unitPrice),
  })),
)
/** A product it may have meant: searched for by its name, so it shows with its own controls. */
function pick(id: string) {
  const product = meant.value.find((item) => item.id === id)
  if (product) query.value = product.name[locale.value as AppLocale]
}
// An error only while there is nothing to show; a failed refresh keeps the list, under a notice.
const { region } = useRegion(order.session, order.catalog, order.usual)
const loading = computed(() => region.value.state === 'loading')
const failed = computed(() => region.value.state === 'error')
const hasUsual = computed(() => (order.usual.data.value?.length ?? 0) > 0)
/** Known to have no usual yet: not while it loads, so the title does not flash. */
const firstOrder = computed(() => order.usual.data.value?.length === 0)
// How the usual quantity is used, the first time the list is open. It stays for that visit, so nothing moves under a finger.
const firstTime = !preferences.usualHintSeen
const showHint = computed(() => firstTime && split.value && !loading.value && !failed.value)
watch(showHint, (on) => {
  if (on) preferences.usualHintSeen = true
})

/** Back to the whole list, the cursor in search to type again. */
function clearSearch() {
  query.value = ''
  input.value?.focus()
}

/** Something not in the catalog goes to the office as a note; it is never priced here. */
function askOffice() {
  if (!order.draftKey.value || trimmed.value === '' || sendState.locked.value || order.changeClosed.value) return
  const request = order.drafts.addRequest(order.draftKey.value, trimmed.value)
  requested.value = { id: request.id, text: request.text }
  query.value = ''
  input.value?.focus()
}

/** Takes the request just added back out, and puts its words back in the search. */
function undoRequest() {
  const taken = requested.value
  if (!taken || !order.draftKey.value) return
  order.drafts.removeRequest(order.draftKey.value, taken.id)
  query.value = taken.text
  requested.value = undefined
}

// The cursor goes to search only when the person came here by tapping search,
// not when the app opens here or they used the switch: a keyboard would cover the list.
onMounted(() => {
  if (route.query.search === '1') input.value?.focus()
})
</script>

<template>
  <OrderLayout
    :title="firstOrder ? t('order.firstOrderTitle') : t('order.productsTab')"
    :title-hidden="!firstOrder"
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <div class="px-4 py-3 max-sm:py-2 desk:px-0 desk:pt-0">
      <!-- On a desk one line while the list has room for the search at a usable width; narrower, the search takes the next line, whole (owner, 2026-12-12). -->
      <div class="flex flex-col gap-3 md:flex-row md:items-center desk:grid desk:grid-cols-[auto_minmax(0,1fr)_auto]">
        <ViewSwitch v-if="tabs" current="products" :ready="favorites.ready.value.length" class="min-w-0 md:shrink-0" />
        <SearchField ref="input" v-model="query" class="min-w-0 md:flex-1 desk:col-start-2 desk:@max-[46rem]/olist:col-span-full desk:@max-[46rem]/olist:col-start-1 desk:@max-[46rem]/olist:row-start-2" :compact="desk" :label="t('order.searchLabel')" :placeholder="t('order.searchAll')" />
        <LookSwitch v-if="offered" v-model="look" class="desk:col-start-3 desk:row-start-1" />
      </div>
      <p v-if="firstOrder" class="mt-3 text-sm text-muted">{{ t('order.firstOrderHint') }}</p>
      <p v-if="showHint" class="mt-3 text-sm text-muted">{{ t('order.usualHint') }}</p>
      <p v-if="requested" class="mt-3 flex items-center gap-2 rounded-lg bg-ok-tint py-1 pr-1 pl-3 text-sm font-semibold text-ok" role="status">
        <AppIcon name="check" :size="20" class="shrink-0" />
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ t('order.request.added', { text: requested.text }) }}</span>
        <button type="button" class="pressable min-h-11 shrink-0 rounded-lg px-3 underline underline-offset-4 active:bg-ok/10" @click="undoRequest">{{ t('order.remove.undo') }}</button>
      </p>
    </div>
    <FavoritesArea v-if="!loading && !failed && trimmed === ''" :row="false" />
    <!-- On a desk the side stays while searching, whatever is found, so the list never jumps sideways under the typing. -->
    <template v-if="!loading && !failed && (order.catalog.data.value?.categories.length ?? 0) > 1" #rail>
      <CategoryRail :categories="chips" :chosen="category" @choose="category = $event" />
    </template>
    <CategoryChips v-if="!loading && !failed && chips.length > 1" class="wide:hidden" :categories="chips" :chosen="category" @choose="category = $event" />
    <ColumnHeader v-if="(loading || failed || shown.length > 0) && !pictures" />
    <RegionNotice class="mx-3 mt-2 max-sm:mx-1.5 sm:mx-0" :region="region" @retry="retry" />
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <!-- Typed in place on every screen, phones included (owner, 2026-12-01; decisions.md): the list filters under the field. -->
    <template v-else>
      <RequestsSection v-if="trimmed === ''" v-model:editing="editing" :held-note="heldNote" />
      <template v-if="split">
        <h2 class="px-4 pt-5 text-[1.0625rem] font-semibold desk:flex desk:items-center desk:gap-2 desk:px-0 desk:text-base">
          <AppIcon name="history" :size="18" class="hidden text-muted desk:block" />
          {{ t('order.usualHeading') }}
          <span class="tabular hidden font-normal text-muted desk:inline">{{ t('order.usualCount', { count: usualCount }) }}</span>
        </h2>
        <ProductGroups v-model:editing="editing" :groups="usualGroups" :pictures="pictures" :locked="sendState.held.value" :held-note="heldNote" />
        <h2 v-if="otherGroups.length > 0" class="px-4 pt-8 text-[1.0625rem] font-semibold desk:px-0 desk:text-base">{{ t('order.catalogHeading') }}</h2>
        <ProductGroups v-model:editing="editing" :groups="otherGroups" :pictures="pictures" :locked="sendState.held.value" :held-note="heldNote" anchored />
      </template>
      <ProductGroups v-else v-model:editing="editing" :groups="shown" :pictures="pictures" :locked="sendState.held.value" :held-note="heldNote" anchored />
      <p v-if="noneInCategory" class="px-4 py-5 desk:px-0">
        {{ t('order.noCategoryMatch', { category: chosenName, query: trimmed }) }}
        <button type="button" class="pressable ml-1 min-h-11 rounded-lg px-2 font-semibold text-brand-text underline underline-offset-4 active:bg-tap" @click="category = undefined">
          {{ t('order.filterAll') }}
        </button>
      </p>
      <!-- On a desk, the list's own rows or cards and a request banner (owner, 2026-12-12); a phone's short lines stay above its keyboard. -->
      <SearchMiss v-else-if="desk && (noMatches || meant.length > 0)" v-model:editing="editing" :query="trimmed" :none="noMatches" :similar="meant" :pictures="pictures"
        :locked="sendState.held.value" :held-note="heldNote" :disabled="sendState.locked.value || order.changeClosed.value" @clear="clearSearch" @ask="askOffice" />
      <NotListed v-else-if="noMatches || meant.length > 0" :query="trimmed" :none="noMatches" :suggestions="suggestions" :disabled="sendState.locked.value || order.changeClosed.value" @pick="pick" @ask="askOffice" />
      <RequestBanner v-else-if="desk && trimmed !== ''" :query="trimmed" :alone="false" :disabled="sendState.locked.value || order.changeClosed.value" @ask="askOffice" />
      <div v-else-if="trimmed !== ''" class="px-4 py-5 desk:px-0">
        <button
          type="button"
          class="raised pressable flex min-h-12 w-full items-center gap-2 rounded-lg border border-key-edge bg-key px-4 py-2 text-left font-semibold active:bg-tap disabled:opacity-60 sm:w-auto"
          :disabled="sendState.locked.value || order.changeClosed.value"
          @click="askOffice"
        >
          <AppIcon name="note" :size="20" />
          <span class="min-w-0 [overflow-wrap:anywhere]">{{ t('order.request.ask', { text: trimmed }) }}</span>
        </button>
        <p class="mt-1.5 text-sm text-muted">{{ t('order.request.explain') }}</p>
      </div>
    </template>
  </OrderLayout>
</template>
