<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { Product } from '../../model'
import ColumnHeader from '../components/ColumnHeader.vue'
import RequestBanner from '../components/RequestBanner.vue'
import ProductGroups from './ProductGroups.vue'

/**
 * A search with no exact match, on a desk (owner, 2026-12-12): what was searched and Clear search, the products it
 * may have meant as the list's own rows or cards (ordered right there, at their real quantities), then asking the
 * office. When it matched only inside other words, those show above as usual and only the similar ones follow.
 * A phone keeps its short lines (NotListed), all above the keyboard.
 */
const props = defineProps<{
  query: string
  /** Nothing matched at all; otherwise only inside other words, shown above. */
  none: boolean
  similar: Product[]
  pictures: boolean
  locked: boolean
  heldNote: (id: string) => string | undefined
  disabled: boolean
}>()
const editing = defineModel<string | undefined>('editing')
const emit = defineEmits<{ clear: []; ask: [] }>()
const { t } = useI18n()

const groups = computed(() => (props.similar.length > 0 ? [{ category: { id: 'similar', name: { en: '', es: '' } }, products: props.similar }] : []))
</script>

<template>
  <section class="pt-5">
    <div v-if="none" class="flex flex-wrap items-center gap-x-4 gap-y-1" aria-live="polite">
      <h2 class="flex min-w-0 flex-1 items-center gap-2.5 text-lg font-medium [overflow-wrap:anywhere]">
        <AppIcon name="search" :size="20" class="shrink-0 text-muted" />
        <span class="min-w-0">{{ similar.length > 0 ? t('order.miss.noExact', { query }) : t('order.miss.none', { query }) }}</span>
      </h2>
      <button type="button" class="pressable min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-brand-text hover:bg-brand-tint focus-visible:ring-3 focus-visible:ring-brand-text/25 focus-visible:outline-none" @click="emit('clear')">
        {{ t('order.miss.clear') }}
      </button>
    </div>
    <template v-if="similar.length > 0">
      <h2 class="flex items-baseline gap-2 text-base font-semibold" :class="none ? 'mt-5' : 'mt-3'">
        {{ t('order.miss.similar') }}
        <span class="tabular text-sm font-normal text-muted">{{ t('order.miss.count', { n: similar.length }) }}</span>
      </h2>
      <ColumnHeader v-if="!pictures" class="mt-2" />
      <ProductGroups v-model:editing="editing" :groups="groups" :pictures="pictures" :locked="locked" :held-note="heldNote" bare />
    </template>
    <RequestBanner :query="query" :alone="similar.length === 0" :disabled="disabled" :class="similar.length === 0 && none ? 'mt-5!' : ''" @ask="emit('ask')" />
  </section>
</template>
