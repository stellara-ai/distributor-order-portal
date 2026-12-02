<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import { codeTaken, type ProductRecord, type ProductValues, productTable, writeCsv } from '@core/products'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import type { AppLocale } from '@/shared/i18n'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import LoadingSpinner from '@/shared/LoadingSpinner.vue'
import ProductThumb from '@/shared/ProductThumb.vue'
import SearchField from '@/shared/SearchField.vue'
import { useImportProducts, useProductsQuery, useSaveProduct } from '../../data/productQueries'
import ImportSheet from '../components/products/ImportSheet.vue'
import ProductFinder from '../components/products/ProductFinder.vue'
import ProductForm from '../components/products/ProductForm.vue'
import { useProductPhotos } from './useProductPhotos'
import { vListKeys } from '@/shared/listKeys'

/**
 * Negocio, Productos: every product by category, those without an item code called out until each
 * has one, a product opened to change it, a new one, and the whole list out to a spreadsheet and
 * back. The filter is in the address, so going back keeps it.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const products = useProductsQuery()
const { region, retry } = useRegion(products)
const saving = useSaveProduct()
const importing = useImportProducts()
const form = useTemplateRef('form')
const finder = useTemplateRef('finder')
const importer = useTemplateRef('importer')

const lang = computed(() => locale.value as AppLocale)
const book = computed(() => products.data.value)

const filters = ['all', 'noCode', 'noPhoto', 'traceability', 'inactive'] as const
type Filter = (typeof filters)[number]
const filter = computed<Filter>(() => filters.find((item) => item === route.query.show) ?? 'all')
const passes: Record<Filter, (product: ProductRecord) => boolean> = {
  all: () => true,
  noCode: (product) => product.itemCode === null,
  noPhoto: (product) => !product.photo,
  traceability: (product) => product.traceability,
  inactive: (product) => !product.active,
}
const count = (which: Filter) => book.value?.products.filter(passes[which]).length ?? 0
const filterWords: Record<Filter, () => string> = {
  all: () => t('businessSettings.products.all'),
  noCode: () => t('businessSettings.products.noCode'),
  noPhoto: () => t('businessSettings.products.noPhoto'),
  traceability: () => t('businessSettings.products.traceabilityShort'),
  inactive: () => t('businessSettings.products.inactive'),
}
const show = (which: Filter) => void router.replace({ query: { ...route.query, show: which === 'all' ? undefined : which } })

/** The products shown, under their categories in the business's order. */
const groups = computed(() => {
  const collator = new Intl.Collator(lang.value, { sensitivity: 'base', numeric: true })
  return (book.value?.categories ?? [])
    .map((category) => ({
      id: category.id,
      name: category.name[lang.value],
      products: (book.value?.products ?? []).filter((product) => product.categoryId === category.id && passes[filter.value](product)).sort((one, other) => collator.compare(one.name[lang.value], other.name[lang.value])),
    }))
    .filter((group) => group.products.length > 0)
})
const categories = computed(() => (book.value?.categories ?? []).map((category) => ({ id: category.id, name: category.name[lang.value] })))

/** The product last opened, shown chosen when its sheet closes. */
const chosen = ref<string>()
const error = ref<string>()
function open(product?: ProductRecord) {
  error.value = undefined
  photos.clearError()
  chosen.value = product?.id
  finder.value?.close()
  form.value?.open(product)
}
function save(product: ProductValues) {
  saving.mutate(product, {
    onSuccess(id) {
      chosen.value = id
      form.value?.close()
    },
    onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.products.invalid') : t('businessSettings.products.notSaved')),
  })
}
const taken = (code: string, except?: string) => (book.value ? codeTaken(book.value, code, except) : false)

const photos = useProductPhotos(book, chosen)
const { desk, thumbOf, requestOf } = photos

// A notice's link opens its product: /office/settings/products?product=<id>.
watch(
  () => [route.query.product, book.value] as const,
  ([asked, loaded]) => {
    const product = typeof asked === 'string' ? loaded?.products.find((item) => item.id === asked) : undefined
    // Only once the sheet is on the page: with the products already read, this runs before it is drawn.
    if (!product || !form.value) return
    open(product)
    void router.replace({ query: { ...route.query, product: undefined } })
  },
  { immediate: true, flush: 'post' },
)

function download() {
  if (!book.value) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([writeCsv(productTable(book.value))], { type: 'text/csv;charset=utf-8' }))
  link.download = `${t('businessSettings.products.fileName')}-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

const imported = ref<{ added: number; changed: number }>()
const importError = ref<string>()
function openImport() {
  imported.value = undefined
  importError.value = undefined
  importer.value?.open()
}
function bringBack(table: string[][]) {
  importing.mutate(table, {
    onSuccess: (result) => (imported.value = { added: result.added, changed: result.changed }),
    onError: (failure) => (importError.value = isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.products.changedSince') : t('businessSettings.products.notImported')),
  })
}
const action = 'raised pressable flex min-h-12 items-center justify-center gap-2 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap'
</script>

<template>
  <div class="px-4 py-3.5">
    <AsyncRegion :region="region" :count="6" @retry="retry">
      <SearchField model-value="" opens class="mb-3" @open="finder?.open()" :label="t('order.searchLabel')" :placeholder="t('order.searchAll')" />
      <div class="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" :aria-label="t('businessSettings.products.show')">
        <button v-for="which in filters" :key="which" type="button" class="pressable min-h-11 shrink-0 rounded-full px-3.5 font-semibold" :class="filter === which ? 'bg-brand text-on-brand' : 'border border-key-edge bg-key active:bg-tap'" :aria-pressed="filter === which" @click="show(which)">
          {{ filterWords[which]() }} <span class="ml-0.5 tabular-nums opacity-80">{{ count(which) }}</span>
        </button>
      </div>

      <section v-if="filter !== 'noCode' && count('noCode') > 0" class="mb-3 rounded-lg bg-waiting-tint px-4 py-3">
        <p class="font-semibold text-waiting">{{ t('businessSettings.products.noCodeNotice', count('noCode')) }}</p>
        <p class="text-sm text-waiting">{{ t('businessSettings.products.noCodeHint') }}</p>
        <button type="button" class="pressable mt-1 min-h-11 font-semibold text-waiting underline underline-offset-2" @click="show('noCode')">{{ t('businessSettings.products.showThem') }}</button>
      </section>

      <p v-if="book && book.products.length === 0" class="mb-3 text-muted">{{ t('businessSettings.products.empty') }}</p>
      <p v-else-if="groups.length === 0" class="mb-3 text-muted">{{ t('businessSettings.products.noneShown') }}</p>
      <div v-list-keys>
      <section v-for="group in groups" :key="group.id" class="mb-4">
        <h3 class="quiet-label mb-1.5 [overflow-wrap:anywhere]">{{ group.name }}</h3>
        <ul class="divide-y divide-line overflow-hidden rounded-lg border border-line">
          <li v-for="product in group.products" :key="product.id">
            <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap" :class="{ 'ui-chosen': chosen === product.id }" @click="open(product)">
              <ProductThumb v-if="desk" :src="thumbOf(product)" />
              <span class="min-w-0 flex-1">
                <span class="block font-semibold [overflow-wrap:anywhere]" :class="{ 'text-muted': !product.active }">{{ product.name[lang] }}</span>
                <span class="block text-sm text-muted [overflow-wrap:anywhere]">
                  <span v-if="product.itemCode" class="tabular-nums">{{ product.itemCode }}</span>
                  <span v-else class="font-semibold text-waiting">{{ t('businessSettings.products.noCode') }}</span>
                  <template v-if="product.unit[lang]">{{ t('order.summary.separator') }}{{ product.unit[lang] }}</template>
                </span>
                <span v-if="requestOf(product.id)?.status === 'waiting'" class="flex items-center gap-1.5 text-sm text-muted"><LoadingSpinner :size="14" />{{ t('businessSettings.products.generatingShort') }}</span>
                <span v-else-if="requestOf(product.id)?.status === 'ready'" class="block text-sm font-semibold text-brand-text">{{ t('businessSettings.products.reviewPhoto') }}</span>
              </span>
              <span v-if="product.traceability" class="shrink-0 rounded-full bg-well px-2 py-0.5 text-xs font-semibold">{{ t('businessSettings.products.traceabilityShort') }}</span>
              <span v-if="!product.active" class="shrink-0 rounded-full bg-well px-2 py-0.5 text-xs font-semibold text-muted">{{ t('businessSettings.products.inactive') }}</span>
              <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
            </button>
          </li>
        </ul>
      </section>
      </div>
    </AsyncRegion>

    <button type="button" :class="[action, 'mt-1 w-full']" @click="open()"><AppIcon name="plus" :size="20" />{{ t('businessSettings.products.add') }}</button>
    <div class="mt-2 grid grid-cols-2 gap-2">
      <button type="button" :class="action" :disabled="!book" @click="download">{{ t('businessSettings.products.export') }}</button>
      <button type="button" :class="action" :disabled="!book" @click="openImport">{{ t('businessSettings.products.import') }}</button>
    </div>
    <p class="mt-1.5 text-sm text-muted">{{ t('businessSettings.products.spreadsheetHint') }}</p>

    <ProductFinder ref="finder" :products="book?.products ?? []" :lang="lang" @pick="open" />
    <ProductForm ref="form" :categories="categories" :taken="taken" :saving="saving.isPending.value" :error="error" :photo="photos.sheet.value" @save="save" @photo="photos.pick" @remove-photo="photos.remove" @generate-photo="photos.generate" @answer-photo="photos.answer" />
    <ImportSheet ref="importer" :book="book" :importing="importing.isPending.value" :error="importError" :done="imported" @import="bringBack" />
  </div>
</template>
