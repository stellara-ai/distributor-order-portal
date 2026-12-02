<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { filtersOn, type OrderSearch } from '@core/orderSearch'
import AppIcon from '@/shared/AppIcon.vue'
import SearchField from '@/shared/SearchField.vue'

/**
 * Above the office's order search: the words searched (order or invoice number, client), the
 * Filters button with how many are on, each filter on as a chip that takes it off, how many orders
 * match, and Export. The words search as they are typed, after a short pause.
 */
const props = defineProps<{
  search: OrderSearch
  matches?: number
  /** Each filter on, in words, with the search without it. */
  chips: readonly { label: string; without: OrderSearch }[]
  /** Export is offered: the person may see invoices. */
  exportable: boolean
}>()
const emit = defineEmits<{ change: [search: OrderSearch]; filters: []; export: [] }>()
const { t } = useI18n()

const words = ref(props.search.words ?? '')
watch(
  () => props.search.words,
  (now) => {
    if ((now ?? '') !== words.value.trim()) words.value = now ?? ''
  },
)
let pause: ReturnType<typeof setTimeout> | undefined
watch(words, (typed) => {
  clearTimeout(pause)
  pause = setTimeout(() => {
    const said = typed.trim()
    if (said === (props.search.words ?? '')) return
    const next: OrderSearch = { ...props.search }
    if (said) next.words = said
    else delete next.words
    emit('change', next)
  }, 300)
})
onScopeDispose(() => clearTimeout(pause))

const count = computed(() => filtersOn(props.search))
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center gap-2">
      <SearchField v-model="words" class="min-w-0 flex-1" :label="t('office.find.searchPlaceholder')" :placeholder="t('office.find.searchPlaceholder')" />
      <button type="button" class="raised pressable flex min-h-12 shrink-0 items-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap" @click="emit('filters')">
        <AppIcon name="filter" :size="20" />
        <span>{{ count > 0 ? t('office.find.filtersOn', { n: count }) : t('office.find.filters') }}</span>
      </button>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <button
        v-for="chip in chips"
        :key="chip.label"
        type="button"
        class="pressable flex min-h-9 items-center gap-1 rounded-full bg-chosen px-3 text-sm font-semibold text-brand-text active:bg-tap"
        :aria-label="t('office.find.remove', { filter: chip.label })"
        @click="emit('change', chip.without)"
      >
        {{ chip.label }}<AppIcon name="close" :size="16" />
      </button>
      <span v-if="matches !== undefined" class="tabular text-sm text-muted">{{ t('office.find.matches', matches) }}</span>
      <button v-if="exportable" type="button" class="pressable ml-auto flex min-h-11 items-center gap-1.5 rounded-lg px-3 font-semibold text-brand-text active:bg-tap" @click="emit('export')">
        <AppIcon name="download" :size="20" />{{ t('office.find.export') }}
      </button>
    </div>
  </div>
</template>
