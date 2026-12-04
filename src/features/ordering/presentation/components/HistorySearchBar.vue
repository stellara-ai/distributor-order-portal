<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { OrderSearch } from '@core/orderSearch'
import AppIcon from '@/shared/AppIcon.vue'
import FindChips from '@/shared/FindChips.vue'

/**
 * Finding one of the location's orders: Filters beside the tabs (words, days, status in one sheet),
 * and Export, for what is shown; then what is asked as chips, how many match, and a way back when
 * none does.
 */
defineProps<{ asking: boolean; words?: string; chips: readonly { label: string; without: OrderSearch }[]; matches: number; sortLine: string }>()
const emit = defineEmits<{ filters: []; export: []; change: [search: OrderSearch]; clearWords: []; clear: [] }>()
const { t } = useI18n()
</script>

<template>
  <div>
    <div class="flex items-center gap-2">
      <slot />
      <button
        type="button"
        class="raised pressable relative ml-auto flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 font-normal hc:font-semibold active:bg-tap"
        aria-haspopup="dialog"
        @click="emit('filters')"
      >
        <AppIcon name="filter" :size="20" />{{ asking ? t('find.filtersOn', { n: chips.length + (words ? 1 : 0) }) : t('find.filters') }}
      </button>
      <button
        type="button"
        class="raised pressable flex size-11 shrink-0 items-center justify-center rounded-lg border border-key-edge bg-key active:bg-tap"
        aria-haspopup="dialog"
        :aria-label="t('find.export')"
        :title="t('find.export')"
        @click="emit('export')"
      >
        <AppIcon name="download" :size="20" />
      </button>
    </div>
    <FindChips v-if="asking" class="mt-3" :words="words" :chips="chips" :matches="matches" :sort-line="sortLine" @change="emit('change', $event)" @clear-words="emit('clearWords')" />
    <div v-if="asking && matches === 0" class="py-12 text-center">
      <p class="text-muted [overflow-wrap:anywhere]" role="status">{{ words ? t('order.noMatches', { query: words }) : t('find.noMatchFiltered') }}</p>
      <button type="button" class="pressable mt-3 min-h-11 rounded-lg px-4 font-semibold text-brand-text active:bg-tap" @click="emit('clear')">{{ t('find.clearFilters') }}</button>
    </div>
  </div>
</template>
