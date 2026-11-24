<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Category, Product } from '@/shared/catalogTypes'
import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { matchesSearch } from '@/shared/productSearch'
import SheetDialog from '@/shared/SheetDialog.vue'

/** A product of the client's catalog, or a new one written in: to add to an order, or to send instead of a line. */
const props = defineProps<{
  title: string
  products: Product[] | undefined
  failed: boolean
  /** Already on the order: not offered again, and only listed, last, when searched for. */
  taken: ReadonlySet<string>
  /** Offered first: the category of the line a product is chosen instead of. */
  category?: Category
}>()
const emit = defineEmits<{ pick: [product: Product]; pickNew: [name: string]; retry: [] }>()

const { t, locale } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
const input = useTemplateRef('input')
const query = ref('')

const lang = computed(() => locale.value as AppLocale)
const typed = computed(() => query.value.trim())
const found = computed(() => {
  const collator = new Intl.Collator(lang.value, { sensitivity: 'base', numeric: true })
  return (props.products ?? [])
    .filter((product) => matchesSearch(product, query.value) && (typed.value !== '' || !props.taken.has(product.id)))
    .sort((a, b) => collator.compare(a.name[lang.value], b.name[lang.value]))
})

/** The same kind first, then the rest, then what is already on the order. Headings only where there is more than one group. */
const groups = computed(() => {
  const free = found.value.filter((product) => !props.taken.has(product.id))
  const alike = (product: Product) => product.categoryId === props.category?.id
  return [
    { key: 'alike', title: props.category?.name[lang.value], products: free.filter(alike) },
    { key: 'others', title: props.category ? t('office.picker.others') : undefined, products: free.filter((product) => !alike(product)) },
    { key: 'taken', title: undefined, products: found.value.filter((product) => props.taken.has(product.id)) },
  ].filter((group) => group.products.length > 0)
})

async function open() {
  query.value = ''
  sheet.value?.open()
  await nextTick()
  // A keyboard starts typing at once; on touch the list stays in view until the search is tapped.
  if (globalThis.matchMedia?.('(pointer: fine)').matches) input.value?.focus()
}

defineExpose({ open, close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog ref="sheet" :title="title">
    <div class="px-4 pt-3">
      <label class="relative block">
        <span class="sr-only">{{ t('order.searchLabel') }}</span>
        <AppIcon name="search" :size="20" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          ref="input"
          v-model="query"
          type="search"
          maxlength="120"
          enterkeyhint="search"
          autocomplete="off"
          autocorrect="off"
          :placeholder="t('order.searchAll')"
          class="h-12 w-full rounded-xl border border-line-strong bg-ground pr-3 pl-10 text-base placeholder:text-muted focus:outline-none focus-visible:ring-3 focus-visible:ring-brand-text"
        />
      </label>
      <button
        v-if="typed"
        type="button"
        class="pressable mt-2 flex min-h-12 w-full items-center gap-2 rounded-xl border border-edge px-3 py-2 text-left font-semibold [overflow-wrap:anywhere] active:bg-well"
        @click="emit('pickNew', typed)"
      >
        <AppIcon name="plus" :size="20" class="shrink-0" />
        <span class="min-w-0">{{ t('office.picker.new', { name: typed }) }}</span>
      </button>
      <p v-else class="mt-2 text-sm text-muted">{{ t('office.picker.newHint') }}</p>
    </div>

    <div v-if="failed" class="px-4 py-8 text-center" role="alert">
      <p class="font-semibold">{{ t('order.loadFailed') }}</p>
      <button type="button" class="pressable mt-3 h-11 rounded-lg border border-line-strong px-5 font-semibold active:bg-well" @click="emit('retry')">
        {{ t('order.retry') }}
      </button>
    </div>
    <p v-else-if="!products" class="px-4 py-8 text-center text-muted" role="status">{{ t('office.loading') }}</p>
    <p v-else-if="found.length === 0 && typed" class="px-4 py-8 text-center text-muted">{{ t('order.noMatches', { query: typed }) }}</p>
    <div v-else class="mt-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <template v-for="group in groups" :key="group.key">
        <h3 v-if="group.title && groups.length > 1" class="bg-well px-4 py-1.5 text-sm font-bold">{{ group.title }}</h3>
        <ul class="border-t border-line">
          <li v-for="product in group.products" :key="product.id" class="border-b border-line">
            <button
              type="button"
              class="pressable flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-well active:bg-well disabled:opacity-60"
              :disabled="taken.has(product.id)"
              @click="emit('pick', product)"
            >
              <span class="min-w-0 flex-1">
                <span class="block font-semibold [overflow-wrap:anywhere]">{{ product.name[lang] }}</span>
                <span class="block text-sm text-muted">{{ product.unit[lang] }}</span>
              </span>
              <span class="tabular shrink-0 text-sm" :class="taken.has(product.id) || product.unitPrice !== null ? '' : 'font-semibold text-waiting'">
                {{ taken.has(product.id) ? t('office.picker.onOrder') : product.unitPrice === null ? t('order.noPrice') : format.money(product.unitPrice) }}
              </span>
            </button>
          </li>
        </ul>
      </template>
    </div>
  </SheetDialog>
</template>
