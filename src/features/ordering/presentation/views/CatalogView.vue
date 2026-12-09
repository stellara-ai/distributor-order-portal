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
import CategoryBand from '../components/CategoryBand.vue'
import CategoryChips from '../components/CategoryChips.vue'
import ColumnHeader from '../components/ColumnHeader.vue'
import { useRegion } from '@/shared/region'
import RegionNotice from '@/shared/RegionNotice.vue'
import ListStatus from '../components/ListStatus.vue'
import NotListed from '../components/NotListed.vue'
import OrderLayout from './OrderLayout.vue'
import ProductRow from '../components/ProductRow.vue'
import ViewSwitch from '../components/ViewSwitch.vue'
import { groupByCategory } from './search'
import { useSendState } from './sendState'
import { useHeldNote } from './changeOrder'
import { useListFilter } from './useListFilter'
import { useOrder } from './useOrder'
import { useReload } from './useReload'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const order = useOrder()
const retry = useReload()
const sendState = useSendState(order)
const heldNote = useHeldNote(order)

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
const { region } = useRegion(order.session, order.catalog)
const loading = computed(() => region.value.state === 'loading')
const failed = computed(() => region.value.state === 'error')
const hasUsual = computed(() => (order.usual.data.value?.length ?? 0) > 0)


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
    :title="hasUsual ? t('order.catalogTitle') : t('order.firstOrderTitle')"
    :title-hidden="hasUsual"
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <div class="px-4 py-3 max-sm:py-2 desk:px-0 desk:pt-0">
      <div class="flex flex-col gap-3 md:flex-row md:items-center">
        <ViewSwitch v-if="hasUsual" current="all" class="min-w-0 md:flex-1" />
        <SearchField ref="input" v-model="query" class="min-w-0 md:flex-1" :label="t('order.searchLabel')" :placeholder="t('order.searchAll')" />
      </div>
      <p v-if="!hasUsual && !loading" class="mt-3 text-sm text-muted">{{ t('order.firstOrderHint') }}</p>
      <p v-if="requested" class="mt-3 flex items-center gap-2 rounded-lg bg-ok-tint py-1 pr-1 pl-3 text-sm font-semibold text-ok" role="status">
        <AppIcon name="check" :size="20" class="shrink-0" />
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ t('order.request.added', { text: requested.text }) }}</span>
        <button type="button" class="pressable min-h-11 shrink-0 rounded-lg px-3 underline underline-offset-4 active:bg-ok/10" @click="undoRequest">{{ t('order.remove.undo') }}</button>
      </p>
    </div>
    <CategoryChips v-if="!loading && !failed && chips.length > 1" :categories="chips" :chosen="category" @choose="category = $event" />
    <ColumnHeader v-if="loading || failed || shown.length > 0" />
    <RegionNotice class="mx-3 mt-2 max-sm:mx-1.5 sm:mx-0" :region="region" @retry="retry" />
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <!-- Typed in place on every screen, phones included (owner, 2026-12-01; decisions.md): the list filters under the field. -->
    <template v-else>
      <section
        v-for="group in shown"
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
      <p v-if="noneInCategory" class="px-4 py-5 desk:px-0">
        {{ t('order.noCategoryMatch', { category: chosenName, query: trimmed }) }}
        <button type="button" class="pressable ml-1 min-h-11 rounded-lg px-2 font-semibold text-brand-text underline underline-offset-4 active:bg-tap" @click="category = undefined">
          {{ t('order.filterAll') }}
        </button>
      </p>
      <NotListed
        v-else-if="noMatches || meant.length > 0"
        :query="trimmed"
        :none="noMatches"
        :suggestions="suggestions"
        :disabled="sendState.locked.value || order.changeClosed.value"
        @pick="pick"
        @ask="askOffice"
      />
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
