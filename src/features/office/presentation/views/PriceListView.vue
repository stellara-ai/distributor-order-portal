<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import { priceTable } from '@core/priceLists'
import { type ProductRecord, writeCsv } from '@core/products'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import SearchField from '@/shared/SearchField.vue'
import { useImportPrices, usePriceListQuery, usePriceListsQuery, useRemovePriceList, useSavePriceList, useSetPrices } from '../../data/priceQueries'
import { useProductsQuery } from '../../data/productQueries'
import PriceImportSheet from '../components/prices/PriceImportSheet.vue'
import PriceListForm from '../components/prices/PriceListForm.vue'
import PriceSheet from '../components/prices/PriceSheet.vue'
import ProductFinder from '../components/products/ProductFinder.vue'
import OfficeLayout from './OfficeLayout.vue'

/**
 * One price list: who orders at it, every product with its price on it or "Not on this list", a
 * product pressed to set or take off its price, and the whole list out to a spreadsheet and back.
 * The filter is in the address, so going back keeps it.
 */
const props = defineProps<{ listId: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const route = useRoute()
const router = useRouter()
const list = usePriceListQuery(computed(() => props.listId))
const products = useProductsQuery()
const summaries = usePriceListsQuery()
const { region, retry } = useRegion(list)
const setting = useSetPrices()
const saving = useSavePriceList()
const removing = useRemovePriceList()
const importing = useImportPrices()
const form = useTemplateRef('form')
const sheet = useTemplateRef('sheet')
const finder = useTemplateRef('finder')
const importer = useTemplateRef('importer')

const lang = computed(() => locale.value as AppLocale)
const shown = computed(() => list.data.value)
const summary = computed(() => summaries.data.value?.find((item) => item.id === props.listId))
const who = computed(() => [...(summary.value?.clients ?? []).map((client) => client.name), ...(summary.value?.locations ?? []).map((location) => `${location.name} (${location.clientName})`)].join(', '))
const priceOf = (product: ProductRecord) => shown.value?.prices[product.id]

const filters = ['all', 'priced', 'unpriced'] as const
type Filter = (typeof filters)[number]
const filter = computed<Filter>(() => filters.find((item) => item === route.query.show) ?? 'all')
const passes: Record<Filter, (product: ProductRecord) => boolean> = { all: () => true, priced: (product) => priceOf(product) !== undefined, unpriced: (product) => priceOf(product) === undefined }
const filterWords: Record<Filter, () => string> = { all: () => t('businessSettings.products.all'), priced: () => t('businessSettings.prices.onList'), unpriced: () => t('businessSettings.prices.notOnList') }
const active = computed(() => (products.data.value?.products ?? []).filter((product) => product.active || priceOf(product) !== undefined))
const count = (which: Filter) => active.value.filter(passes[which]).length
const groups = computed(() => {
  const collator = new Intl.Collator(lang.value, { sensitivity: 'base', numeric: true })
  return (products.data.value?.categories ?? [])
    .map((category) => ({ id: category.id, name: category.name[lang.value], items: active.value.filter((product) => product.categoryId === category.id && passes[filter.value](product)).sort((a, b) => collator.compare(a.name[lang.value], b.name[lang.value])) }))
    .filter((group) => group.items.length > 0)
})

/** The product last opened, shown chosen when its sheet closes. */
const chosen = ref<string>()
const error = ref<string>()
const failed = (failure: unknown, otherwise: string) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : otherwise)
function open(product: ProductRecord) {
  error.value = undefined
  chosen.value = product.id
  finder.value?.close()
  sheet.value?.open({ id: product.id, name: product.name[lang.value], unit: product.unit[lang.value], ...(priceOf(product) !== undefined ? { price: priceOf(product) } : {}) })
}
function setPrice(productId: string, price: number | null) {
  setting.mutate({ listId: props.listId, changes: [{ productId, price }] }, { onSuccess: () => sheet.value?.close(), onError: (failure) => failed(failure, t('businessSettings.prices.notSaved')) })
}
function saveList(edit: { id?: string; name: string; isDefault: boolean }) {
  saving.mutate(edit, { onSuccess: () => form.value?.close(), onError: (failure) => failed(failure, failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.prices.nameTaken') : t('businessSettings.prices.notSaved')) })
}
function removeList(id: string) {
  removing.mutate(id, {
    onSuccess: () => void router.replace({ name: 'office-settings-section', params: { section: 'prices' } }),
    onError: (failure) => failed(failure, failure instanceof RefusedError && failure.refusal === 'in_use' ? t('businessSettings.prices.inUse') : t('businessSettings.prices.notSaved')),
  })
}
function download() {
  if (!shown.value || !products.data.value) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([writeCsv(priceTable(products.data.value.products, shown.value))], { type: 'text/csv;charset=utf-8' }))
  link.download = `${shown.value.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
const imported = ref<{ set: number; removed: number }>()
const importError = ref<string>()
function bringBack(table: string[][]) {
  importing.mutate({ listId: props.listId, table }, { onSuccess: (result) => (imported.value = { set: result.set, removed: result.removed }), onError: (failure) => (importError.value = isNotAllowed(failure) ? t('common.notAllowed') : t('businessSettings.products.notImported')) })
}
const action = 'raised pressable flex min-h-12 items-center justify-center gap-2 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap'
</script>

<template>
  <OfficeLayout :title="shown?.name ?? t('businessSettings.sections.prices')" :back="{ name: 'office-settings-section', params: { section: 'prices' } }">
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <template v-if="shown">
          <button type="button" class="ui-card pressable flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left active:bg-tap" @click="(error = undefined), form?.open(shown)">
            <span class="min-w-0 flex-1">
              <span class="block text-xl font-bold [overflow-wrap:anywhere]">{{ shown.name }}</span>
              <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ shown.isDefault ? t('businessSettings.prices.defaultShort') + t('order.summary.separator') : '' }}{{ who || t('businessSettings.prices.nobody') }}</span>
            </span>
            <span class="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 font-semibold"><AppIcon name="edit" :size="18" />{{ t('businessSettings.prices.edit') }}</span>
          </button>
          <p v-if="error" class="mt-2 text-sm font-semibold text-problem" role="alert">{{ error }}</p>

          <SearchField model-value="" opens class="mt-4 mb-3" @open="finder?.open()" :label="t('order.searchLabel')" :placeholder="t('order.searchAll')" />
          <div class="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" :aria-label="t('businessSettings.products.show')">
            <button v-for="which in filters" :key="which" type="button" class="pressable min-h-11 shrink-0 rounded-full px-3.5 font-semibold" :class="filter === which ? 'bg-brand text-on-brand' : 'border border-key-edge bg-key active:bg-tap'" :aria-pressed="filter === which" @click="router.replace({ query: { ...route.query, show: which === 'all' ? undefined : which } })">
              {{ filterWords[which]() }} <span class="ml-0.5 tabular-nums opacity-80">{{ count(which) }}</span>
            </button>
          </div>
          <section v-for="group in groups" :key="group.id" class="mb-4">
            <h2 class="quiet-label mb-1.5 [overflow-wrap:anywhere]">{{ group.name }}</h2>
            <ul class="divide-y divide-line overflow-hidden rounded-lg border border-line bg-ground">
              <li v-for="product in group.items" :key="product.id">
                <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap" :class="{ 'ui-chosen': chosen === product.id }" @click="open(product)">
                  <span class="min-w-0 flex-1">
                    <span class="block font-semibold [overflow-wrap:anywhere]">{{ product.name[lang] }}</span>
                    <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ product.itemCode ?? t('businessSettings.products.noCode') }}{{ product.unit[lang] ? t('order.summary.separator') + product.unit[lang] : '' }}</span>
                  </span>
                  <span v-if="priceOf(product) !== undefined" class="tabular shrink-0 font-semibold">{{ format.money(priceOf(product) ?? 0) }}</span>
                  <span v-else class="shrink-0 text-sm text-muted">{{ t('businessSettings.prices.notOnListShort') }}</span>
                </button>
              </li>
            </ul>
          </section>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" :class="action" @click="download">{{ t('businessSettings.products.export') }}</button>
            <button type="button" :class="action" @click="(imported = undefined), (importError = undefined), importer?.open()">{{ t('businessSettings.products.import') }}</button>
          </div>
          <p class="mt-1.5 text-sm text-muted">{{ t('businessSettings.prices.spreadsheetHint') }}</p>
        </template>
      </AsyncRegion>
    </div>
    <ProductFinder ref="finder" :products="active" :lang="lang" @pick="open" />
    <PriceSheet ref="sheet" :saving="setting.isPending.value" :error="error" @save="setPrice" />
    <PriceListForm ref="form" :lists="[]" :saving="saving.isPending.value || removing.isPending.value" :error="error" @save="saveList" @remove="removeList" />
    <PriceImportSheet ref="importer" :products="products.data.value?.products ?? []" :list="shown" :importing="importing.isPending.value" :error="importError" :done="imported" @import="bringBack" />
  </OfficeLayout>
</template>
