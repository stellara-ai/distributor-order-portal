<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ProductRecord } from '@core/products'
import { foldText } from '@/shared/productSearch'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/** Finding a product to open by any word of its names or its item code, in the full-screen search on a phone. */
const props = defineProps<{ products: ProductRecord[]; lang: 'en' | 'es' }>()
const emit = defineEmits<{ pick: [product: ProductRecord] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const input = useTemplateRef('input')
const query = ref('')

const found = computed(() => {
  const words = foldText(query.value).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  return props.products.filter((product) => {
    const haystack = foldText(`${product.itemCode ?? ''} ${product.name.en} ${product.name.es}`)
    return words.every((word) => haystack.includes(word))
  })
})

async function open() {
  query.value = ''
  sheet.value?.open()
  await nextTick()
  if (globalThis.matchMedia?.('(pointer: fine)').matches) input.value?.focus()
}
defineExpose({ open, close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog ref="sheet" :title="t('businessSettings.products.search')" search>
    <template #pinned>
      <div class="px-4 pt-1 pb-3"><SearchField ref="input" v-model="query" :label="t('order.searchLabel')" :placeholder="t('order.searchAll')" /></div>
    </template>
    <ul v-if="found.length > 0" class="divide-y divide-line px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="product in found" :key="product.id">
        <button type="button" class="pressable flex min-h-14 w-full flex-col justify-center py-2 text-left active:bg-tap" @click="emit('pick', product)">
          <span class="font-semibold [overflow-wrap:anywhere]">{{ product.name[lang] }}</span>
          <span class="text-sm text-muted [overflow-wrap:anywhere]">{{ product.itemCode ?? t('businessSettings.products.noCode') }}{{ product.unit[lang] ? t('order.summary.separator') + product.unit[lang] : '' }}</span>
        </button>
      </li>
    </ul>
    <p v-else-if="query.trim()" class="px-4 py-6 text-center text-muted">{{ t('order.noMatches', { query: query.trim() }) }}</p>
  </SheetDialog>
</template>
