<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { OrderSearch } from '@core/orderSearch'
import AppIcon from './AppIcon.vue'

/**
 * What the office's order search asks, under its views: the words and each filter as a chip a tap
 * takes off, only when something is asked; then how many orders match and how they are sorted.
 * The same on a phone and a desk.
 */
defineProps<{
  words?: string
  chips: readonly { label: string; without: OrderSearch }[]
  matches?: number
  /** "Delivery day, newest first". */
  sortLine: string
  /** Offers Export at the end of the count line (a phone: the desk has it in its bar). */
  exportable?: boolean
  /** Offers keeping the search as a view (`save`), or changing the person's own view it is (`edit`). */
  view?: 'save' | 'edit'
}>()
const emit = defineEmits<{ change: [search: OrderSearch]; clearWords: []; export: []; view: [] }>()
const { t } = useI18n()
const chip = 'pressable flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-chosen px-3 text-sm font-normal whitespace-nowrap text-brand-text hc:font-semibold active:bg-tap'
</script>

<template>
  <div>
    <div v-if="words || chips.length > 0" class="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      <button v-if="words" type="button" :class="chip" :aria-label="t('find.remove', { filter: words })" @click="emit('clearWords')">
        {{ t('find.wordsChip', { words }) }}<AppIcon name="close" :size="16" />
      </button>
      <button v-for="item in chips" :key="item.label" type="button" :class="chip" :aria-label="t('find.remove', { filter: item.label })" @click="emit('change', item.without)">
        {{ item.label }}<AppIcon name="close" :size="16" />
      </button>
    </div>
    <div v-if="matches !== undefined" class="mt-1 flex items-center gap-2">
      <p class="tabular min-w-0 flex-1 px-1 text-sm text-muted" aria-live="polite">{{ t('find.matches', matches) }}{{ t('order.summary.separator') }}{{ sortLine }}</p>
      <button v-if="view" type="button" class="pressable flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-text active:bg-tap" aria-haspopup="dialog" @click="emit('view')">
        <AppIcon :name="view === 'edit' ? 'edit' : 'pin'" :size="18" />{{ view === 'edit' ? t('views.editView') : t('views.saveView') }}
      </button>
      <button v-if="exportable" type="button" class="pressable flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-text active:bg-tap" aria-haspopup="dialog" @click="emit('export')">
        <AppIcon name="download" :size="18" />{{ t('find.export') }}
      </button>
    </div>
  </div>
</template>
