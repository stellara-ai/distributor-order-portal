<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { closeMatches, matchesSearch } from '@/shared/productSearch'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import CategoryBand from '../components/CategoryBand.vue'
import ColumnHeader from '../components/ColumnHeader.vue'
import { useRegion } from '@/shared/region'
import RegionNotice from '@/shared/RegionNotice.vue'
import ListStatus from '../components/ListStatus.vue'
import OrderLayout from './OrderLayout.vue'
import ProductRow from '../components/ProductRow.vue'
import ViewSwitch from '../components/ViewSwitch.vue'
import { groupByCategory } from './search'
import { useSendState } from './sendState'
import { useHeldNote } from './changeOrder'
import { useOrder } from './useOrder'
import { useReload } from './useReload'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const order = useOrder()
const retry = useReload()
const sendState = useSendState(order)
const heldNote = useHeldNote(order)

const query = ref('')
const editing = ref<string>()
const requested = ref<string>()
const input = useTemplateRef('input')
const drawer = useTemplateRef('drawer')
const drawerInput = useTemplateRef('drawerInput')
/** On a touch screen the search opens full-screen, field on top, so the keyboard covers only results. */
const touch = Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches)
const searching = ref(false)

/** Within the tap itself, so a phone raises its keyboard. */
function openSearch() {
  searching.value = true
  drawer.value?.open()
  drawerInput.value?.focus()
}

function closeSearch() {
  searching.value = false
  query.value = ''
}

const trimmed = computed(() => query.value.trim())

const groups = computed(() => {
  const catalog = order.catalog.data.value
  if (!catalog) return []
  const found = order.products.value.filter((product) => matchesSearch(product, query.value))
  return groupByCategory(found, catalog.categories, locale.value as AppLocale)
})

const noMatches = computed(() => trimmed.value !== '' && groups.value.length === 0)
/** A typo must not become a request the office has to read and price. */
const meant = computed(() => (noMatches.value ? closeMatches(order.products.value, trimmed.value) : []))
// An error only while there is nothing to show; a failed refresh keeps the list, under a notice.
const { region } = useRegion(order.session, order.catalog)
const loading = computed(() => region.value.state === 'loading')
const failed = computed(() => region.value.state === 'error')
const hasUsual = computed(() => (order.usual.data.value?.length ?? 0) > 0)


/** Something not in the catalog goes to the office as a note; it is never priced here. */
function askOffice() {
  if (!order.draftKey.value || trimmed.value === '' || sendState.locked.value || order.changeClosed.value) return
  order.drafts.addRequest(order.draftKey.value, trimmed.value)
  requested.value = trimmed.value
  query.value = ''
  const field = searching.value ? drawerInput.value : input.value
  field?.focus()
}

/** Jumps to a category; it lands just under the column header. */
function jumpTo(categoryId: string) {
  const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  document.getElementById(`category-${categoryId}`)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
}

// The cursor goes to search only when the person came here by tapping search,
// not when the app opens here or they used the switch: a keyboard would cover the list.
onMounted(() => {
  if (route.query.search !== '1') return
  if (touch) openSearch()
  else input.value?.focus()
})
</script>

<template>
  <OrderLayout
    :title="hasUsual ? t('order.catalogTitle') : t('order.firstOrderTitle')"
    :title-hidden="hasUsual"
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <div class="px-4 py-3 max-sm:py-2 desk:px-0 desk:pt-0">
      <div class="flex flex-col gap-3 md:flex-row md:items-center">
        <ViewSwitch v-if="hasUsual" current="all" class="min-w-0 md:flex-1" />
        <SearchField ref="input" v-model="query" :opens="touch" class="min-w-0 md:flex-1" @open="openSearch" />
      </div>
      <p v-if="!hasUsual && !loading" class="mt-3 text-sm text-muted">{{ t('order.firstOrderHint') }}</p>
      <p v-if="requested" class="mt-3 flex items-start gap-2 rounded-lg bg-ok-tint px-3 py-2 text-sm font-semibold text-ok" role="status">
        <AppIcon name="check" :size="20" />
        <span>{{ t('order.request.added', { text: requested }) }}</span>
      </p>
    </div>
    <nav
      v-if="!loading && !failed && groups.length > 1"
      class="flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-3 [scrollbar-width:none] desk:px-0"
      :aria-label="t('order.categoriesLabel')"
    >
      <button
        v-for="group in groups"
        :key="group.category.id"
        type="button"
        class="pressable h-11 max-w-72 shrink-0 overflow-hidden rounded-lg border border-key-edge bg-key px-4 text-sm font-semibold text-ellipsis whitespace-nowrap text-ink active:bg-tap"
        :title="group.category.name[locale as AppLocale]"
        @click="jumpTo(group.category.id)"
      >
        {{ group.category.name[locale as AppLocale] }}
      </button>
    </nav>
    <SheetDialog v-if="touch" ref="drawer" :title="t('order.searchAll')" search @close="closeSearch">
      <template #pinned>
        <div class="px-4 pb-3"><SearchField ref="drawerInput" v-model="query" /></div>
      </template>
      <div id="catalog-search-results" class="pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" />
    </SheetDialog>
    <ColumnHeader v-if="loading || failed || groups.length > 0 || meant.length > 0" />
    <RegionNotice class="mx-3 mt-2 max-sm:mx-1.5 sm:mx-0" :region="region" @retry="retry" />
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <!-- One list: in the full-screen search while it is open, on the page otherwise. -->
    <Teleport v-else defer to="#catalog-search-results" :disabled="!searching">
      <section
        v-for="group in groups"
        :id="`category-${group.category.id}`"
        :key="group.category.id"
        class="ui-card overflow-hidden rounded-lg mx-3 mt-4 max-sm:mx-1.5 max-sm:mt-1 scroll-mt-[calc(2.25rem+env(safe-area-inset-top,0px))] sm:mx-0"
      >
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
      <section v-if="meant.length > 0" class="ui-card overflow-hidden rounded-lg mx-3 mt-4 max-sm:mx-1.5 max-sm:mt-1 sm:mx-0" aria-labelledby="meant-heading">
        <h2 id="meant-heading" class="px-4 py-2.5 font-bold max-sm:px-2.5 desk:px-3" role="status">{{ t('order.didYouMean') }}</h2>
        <ul class="border-t border-line">
          <ProductRow
            v-for="product in meant"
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
      <div v-if="trimmed !== ''" class="px-4 py-5 desk:px-0">
        <p v-if="noMatches && meant.length === 0" class="font-semibold">{{ t('order.noMatches', { query: trimmed }) }}</p>
        <p class="text-sm text-muted" :class="noMatches && meant.length === 0 ? 'mt-1' : ''">{{ t('order.request.explain') }}</p>
        <button
          type="button"
          class="raised pressable mt-3 flex min-h-12 w-full items-center gap-2 rounded-lg border border-key-edge bg-key px-4 py-2 text-left font-normal hc:font-semibold active:bg-tap disabled:opacity-60 sm:w-auto"
          :disabled="sendState.locked.value || order.changeClosed.value"
          @click="askOffice"
        >
          <AppIcon name="note" :size="20" />
          <span class="[overflow-wrap:anywhere]">{{ t('order.request.ask', { text: trimmed }) }}</span>
        </button>
      </div>
    </Teleport>
  </OrderLayout>
</template>
