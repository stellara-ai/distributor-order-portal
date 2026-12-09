<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { usePreferencesStore } from '@/shared/preferences'
import { matchesSearch } from '@/shared/productSearch'
import SearchField from '@/shared/SearchField.vue'
import CategoryBand from '../components/CategoryBand.vue'
import CategoryChips from '../components/CategoryChips.vue'
import ColumnHeader from '../components/ColumnHeader.vue'
import { useRegion } from '@/shared/region'
import RegionNotice from '@/shared/RegionNotice.vue'
import ListStatus from '../components/ListStatus.vue'
import FavoritesArea from './FavoritesArea.vue'
import OrderLayout from './OrderLayout.vue'
import ProductRow from '../components/ProductRow.vue'
import RequestRow from '../components/RequestRow.vue'
import ViewSwitch from '../components/ViewSwitch.vue'
import { groupByCategory } from './search'
import { useHeldNote } from './changeOrder'
import { useSendState } from './sendState'
import { useOrder } from './useOrder'
import { useReload } from './useReload'
import { useListFilter } from './useListFilter'

const { t, locale } = useI18n()
const router = useRouter()
const order = useOrder()
const sendState = useSendState(order)
const retry = useReload()
const heldNote = useHeldNote(order)
const preferences = usePreferencesStore()

const editing = ref<string>()
const { query, category } = useListFilter()
const trimmed = computed(() => query.value.trim())
const searchField = useTemplateRef('searchField')
/** On a phone the field opens from its icon, so the rows keep the room until someone searches. */
const searchOpen = ref(trimmed.value !== '')
async function openSearch() {
  searchOpen.value = true
  await nextTick()
  searchField.value?.focus()
}

/**
 * Products added from the full list that are not on this location's usual list,
 * shown first so everything in the order is on this screen. A row being typed
 * at zero stays until its pad closes.
 */
const added = computed(() =>
  order.products.value.filter(
    (product) =>
      !order.usualQuantities.value.has(product.id) &&
      (order.quantityOf(product.id) > 0 || editing.value === product.id) &&
      matchesSearch(product, query.value),
  ),
)
const requests = computed(() => {
  const words = trimmed.value.toLocaleLowerCase()
  return words === '' ? order.requests.value : order.requests.value.filter((request) => request.text.toLocaleLowerCase().includes(words))
})

function closeRequest(requestId: string) {
  editing.value = undefined
  order.finishRequest(requestId)
}

const groups = computed(() => {
  const catalog = order.catalog.data.value
  if (!catalog) return []
  const usualProducts = order.products.value.filter((product) => order.usualQuantities.value.has(product.id) && matchesSearch(product, query.value))
  return groupByCategory(usualProducts, catalog.categories)
})
const shown = computed(() => (category.value ? groups.value.filter((group) => group.category.id === category.value) : groups.value))
const chips = computed(() => {
  const ids = new Set(groups.value.map((group) => group.category.id))
  if (category.value) ids.add(category.value)
  return (order.catalog.data.value?.categories ?? []).filter((item) => ids.has(item.id)).map((item) => ({ id: item.id, name: item.name[locale.value as AppLocale] }))
})
const chosenName = computed(() => chips.value.find((chip) => chip.id === category.value)?.name ?? '')
/** Searched, and nothing on this screen matches: the way on is the full list, with the same words. */
const noMatch = computed(() => trimmed.value !== '' && shown.value.length === 0 && added.value.length === 0 && requests.value.length === 0)
// A link to a category the business has since removed shows them all.
watch(
  () => order.catalog.data.value,
  (catalog) => {
    if (catalog && category.value && !catalog.categories.some((item) => item.id === category.value)) category.value = undefined
  },
  { immediate: true },
)

// An error only while there is nothing to show; a failed refresh keeps the list, under a notice.
const { region } = useRegion(order.session, order.catalog, order.usual)
const loading = computed(() => region.value.state === 'loading')
const failed = computed(() => region.value.state === 'error')

// A location that has not ordered yet starts on the full catalog.
watch(
  () => order.usual.data.value,
  (usual) => {
    if (usual && usual.length === 0) router.replace({ name: 'order-catalog' })
  },
  { immediate: true },
)

// How the usual quantity is used, the first time this list is open. It stays for that visit, so nothing moves under a finger.
const firstTime = !preferences.usualHintSeen
const showHint = computed(() => firstTime && !loading.value && !failed.value && groups.value.length > 0)
watch(showHint, (shown) => {
  if (shown) preferences.usualHintSeen = true
})
</script>

<template>
  <OrderLayout
    :title="t('order.usualTitle')"
    title-hidden
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <!-- A phone keeps its rows for products: search opens from an icon beside the switch. Wider, it is a field of its own. -->
    <div class="px-4 py-2 sm:py-3 desk:px-0 desk:pt-0">
      <div class="flex items-center gap-2 sm:gap-3">
        <ViewSwitch class="min-w-0 flex-1" current="usual" />
        <button
          v-if="!searchOpen"
          type="button"
          class="pressable flex size-[52px] shrink-0 items-center justify-center rounded-lg border border-key-edge bg-key active:bg-tap sm:hidden"
          :aria-label="t('order.searchUsual')"
          @click="openSearch"
        >
          <AppIcon name="search" />
        </button>
        <SearchField v-model="query" class="hidden min-w-0 flex-1 sm:block" :label="t('order.searchUsualLabel')" :placeholder="t('order.searchUsual')" />
      </div>
      <SearchField v-if="searchOpen" ref="searchField" v-model="query" class="mt-2 sm:hidden" :label="t('order.searchUsualLabel')" :placeholder="t('order.searchUsual')" />
      <p v-if="showHint" class="pt-2 text-sm text-muted sm:pt-3">{{ t('order.usualHint') }}</p>
    </div>
    <FavoritesArea v-if="!loading && !failed && trimmed === ''" />
    <CategoryChips v-if="!loading && !failed && chips.length > 1" :categories="chips" :chosen="category" @choose="category = $event" />
    <ColumnHeader v-if="!noMatch" />
    <RegionNotice class="mx-3 mt-2 max-sm:mx-1.5 sm:mx-0" :region="region" @retry="retry" />
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <template v-else>
      <section v-if="added.length > 0 || requests.length > 0" class="ui-card overflow-hidden rounded-lg mx-3 mt-4 max-sm:mx-1.5 max-sm:mt-1 sm:mx-0" aria-labelledby="added-heading">
        <h2 id="added-heading" class="quiet-label px-4 pt-2.5 pb-1 max-sm:px-2.5 font-semibold hc:bg-brand-tint hc:py-1.5 hc:text-ink desk:px-3">
          {{ t('order.addedHeading') }}
        </h2>
        <ul>
          <ProductRow
            v-for="product in added"
            :key="product.id"
            :product="product"
            :quantity="order.quantityOf(product.id)"
            :locked="sendState.held.value"
            :editing="editing === product.id"
            :show-photo="order.showPhotos.value"
            :held-note="heldNote(product.id)"
            @change="order.setQuantity(product.id, $event)"
            @edit="editing = product.id"
            @close="editing = undefined"
          />
          <RequestRow
            v-for="request in requests"
            :key="request.id"
            :request="request"
            :locked="sendState.held.value"
            :editing="editing === request.id"
            :held-note="heldNote(request.id)"
            @change="order.setRequestQuantity(request.id, $event, editing === request.id)"
            @edit="editing = request.id"
            @close="closeRequest(request.id)"
          />
        </ul>
      </section>
      <section v-for="group in shown" :key="group.category.id" class="ui-card overflow-hidden rounded-lg mx-3 mt-4 max-sm:mx-1.5 max-sm:mt-1 sm:mx-0">
        <CategoryBand :name="group.category.name[locale as AppLocale]" />
        <ul>
          <ProductRow
            v-for="product in group.products"
            :key="product.id"
            :product="product"
            :quantity="order.quantityOf(product.id)"
            :usual-quantity="order.usualQuantities.value.get(product.id)"
            :locked="sendState.held.value"
            :editing="editing === product.id"
            :show-photo="order.showPhotos.value"
            :held-note="heldNote(product.id)"
            @change="order.setQuantity(product.id, $event)"
            @edit="editing = product.id"
            @close="editing = undefined"
          />
        </ul>
      </section>
      <p v-if="noMatch" class="px-4 pt-5 desk:px-0" role="status">{{ t('order.noUsualMatch', { query: trimmed }) }}</p>
      <p v-else-if="category && shown.length === 0" class="px-4 pt-5 desk:px-0" role="status">{{ t('order.noCategoryMatch', { category: chosenName, query: trimmed }) }}</p>
      <div class="px-4 py-6 desk:px-0">
        <RouterLink
          :to="{ name: 'order-catalog', query: trimmed ? { q: trimmed } : {} }"
          class="raised pressable flex min-h-12 items-center justify-center gap-2 rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap"
        >
          <AppIcon name="search" :size="20" />
          <span>{{ trimmed ? t('order.searchAllFor') : t('order.browseAll') }}</span>
        </RouterLink>
      </div>
    </template>
  </OrderLayout>
</template>
