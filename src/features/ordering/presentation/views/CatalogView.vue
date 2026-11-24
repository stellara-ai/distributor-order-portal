<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { closeMatches, matchesSearch } from '@/shared/productSearch'
import CategoryBand from '../components/CategoryBand.vue'
import ColumnHeader from '../components/ColumnHeader.vue'
import ListStatus from '../components/ListStatus.vue'
import OrderLayout from '../components/OrderLayout.vue'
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
const input = ref<HTMLInputElement>()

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
const loading = computed(() => order.session.isPending.value || order.catalog.isPending.value)
const failed = computed(() => order.session.isError.value || order.catalog.isError.value)
const hasUsual = computed(() => (order.usual.data.value?.length ?? 0) > 0)


/** Something not in the catalog goes to the office as a note; it is never priced here. */
function askOffice() {
  if (!order.draftKey.value || trimmed.value === '' || sendState.locked.value || order.changeClosed.value) return
  order.drafts.addRequest(order.draftKey.value, trimmed.value)
  requested.value = trimmed.value
  query.value = ''
  input.value?.focus()
}

/** Jumps to a category; it lands just under the column header. */
function jumpTo(categoryId: string) {
  const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  document.getElementById(`category-${categoryId}`)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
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
    <div class="px-4 py-3 desk:px-0">
      <ViewSwitch v-if="hasUsual" current="all" class="mb-3" />
      <label class="relative block">
        <span class="sr-only">{{ t('order.searchLabel') }}</span>
        <AppIcon name="search" :size="20" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          ref="input"
          v-model="query"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          autocorrect="off"
          :placeholder="t('order.searchAll')"
          class="h-12 w-full rounded-xl border border-line-strong bg-ground pr-3 pl-10 text-base placeholder:text-muted focus:outline-none focus-visible:ring-3 focus-visible:ring-brand-text"
        />
      </label>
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
        class="pressable h-11 shrink-0 rounded-full border border-edge px-4 text-sm font-semibold whitespace-nowrap text-ink active:bg-well"
        @click="jumpTo(group.category.id)"
      >
        {{ group.category.name[locale as AppLocale] }}
      </button>
    </nav>
    <ColumnHeader v-if="loading || failed || groups.length > 0 || meant.length > 0" />
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <template v-else>
      <section
        v-for="group in groups"
        :id="`category-${group.category.id}`"
        :key="group.category.id"
        class="scroll-mt-[calc(2.25rem+env(safe-area-inset-top,0px))]"
      >
        <CategoryBand :name="group.category.name[locale as AppLocale]" />
        <ul>
          <ProductRow
            v-for="product in group.products"
            :key="product.id"
            :product="product"
            :quantity="order.quantityOf(product.id)"
            :usual-quantity="order.usualQuantities.value.get(product.id)"
            :editing="editing === product.id"
            :show-photo="order.showPhotos.value"
            :held-note="heldNote(product.id)"
            @change="order.setQuantity(product.id, $event)"
            @edit="editing = product.id"
            @close="editing = undefined"
          />
        </ul>
      </section>
      <section v-if="meant.length > 0" aria-labelledby="meant-heading">
        <h2 id="meant-heading" class="px-4 py-2.5 font-bold desk:px-3" role="status">{{ t('order.didYouMean') }}</h2>
        <ul class="border-t border-line">
          <ProductRow
            v-for="product in meant"
            :key="product.id"
            :product="product"
            :quantity="order.quantityOf(product.id)"
            :usual-quantity="order.usualQuantities.value.get(product.id)"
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
          class="pressable mt-3 flex min-h-12 w-full items-center gap-2 rounded-xl border border-line-strong px-4 py-2 text-left font-semibold active:bg-well disabled:opacity-60 sm:w-auto"
          :disabled="sendState.locked.value || order.changeClosed.value"
          @click="askOffice"
        >
          <AppIcon name="note" :size="20" />
          <span class="[overflow-wrap:anywhere]">{{ t('order.request.ask', { text: trimmed }) }}</span>
        </button>
      </div>
    </template>
  </OrderLayout>
</template>
