<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { OrderSearch } from '@core/orderSearch'
import AppIcon from './AppIcon.vue'

/**
 * What the office's order search asks, under its views: the words and each filter as a chip a tap
 * takes off, only when something is asked; then how many orders match, the saved view's own filters
 * in words (never chips: they are the view), and how they are sorted. The same on a phone and a desk.
 */
defineProps<{
  words?: string
  chips: readonly { label: string; without: OrderSearch }[]
  matches?: number
  /** "Delivery day, newest first". */
  sortLine: string
  /** Offers keeping the search as a view (`save`), or changing the person's own view it is (`edit`). */
  view?: 'save' | 'edit'
  /** The saved view's own filters, in words: "Coral Gables Hospital, Invoiced: Last month". */
  base?: string
  /** The person's own view open, added to: it may be updated to the search as it is now. */
  update?: boolean
  updating?: boolean
  updateError?: string
}>()
const emit = defineEmits<{ change: [search: OrderSearch]; clearWords: []; view: []; update: [] }>()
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
      <p class="tabular min-w-0 flex-1 px-1 text-sm text-muted [overflow-wrap:anywhere]" aria-live="polite">{{ t('find.matches', matches) }}<template v-if="base">{{ t('order.summary.separator') }}{{ base }}</template>{{ t('order.summary.separator') }}{{ sortLine }}</p>
      <button v-if="update" type="button" class="pressable flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-text active:bg-tap disabled:text-muted" :disabled="updating" :aria-busy="updating" @click="emit('update')">
        <AppIcon name="check" :size="18" />{{ t('views.updateView') }}
      </button>
      <button v-if="view" type="button" class="pressable flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-text active:bg-tap" aria-haspopup="dialog" @click="emit('view')">
        <AppIcon :name="view === 'edit' ? 'edit' : 'pin'" :size="18" />{{ view === 'edit' ? t('views.editView') : t('views.saveView') }}
      </button>
    </div>
    <p v-if="updateError" class="mt-1 px-1 text-sm font-semibold text-problem" role="alert">{{ updateError }}</p>
  </div>
</template>
