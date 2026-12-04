<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Suggestion } from '@core/orderSearch'
import AppIcon from '@/shared/AppIcon.vue'
import SearchField from '@/shared/SearchField.vue'
import SearchSuggestions from './SearchSuggestions.vue'

/**
 * Finding orders on a desk, beside the views. What is typed is not searched as it is: it offers
 * what it may mean under the field (order, invoice, client, location, or everything holding it),
 * and the one picked, by click or by the arrows and Enter, becomes a chip and the field empties.
 * Enter alone picks the first, the most exact. Then Filters (how many are on, on a badge) and
 * Export, as icons named for a screen reader and on hover.
 */
const props = defineProps<{ suggest: (typed: string) => Suggestion[]; filters: number; exportable: boolean }>()
const emit = defineEmits<{ pick: [suggestion: Suggestion]; filters: []; export: [] }>()
const { t } = useI18n()

const typed = ref('')
const focused = ref(false)
const active = ref(0)
const listId = useId()
const items = computed(() => props.suggest(typed.value))
const open = computed(() => focused.value && items.value.length > 0)
watch(typed, () => (active.value = 0))

function pick(item: Suggestion) {
  emit('pick', item)
  typed.value = ''
}

function onKey(event: KeyboardEvent) {
  if (!open.value) return
  const last = items.value.length - 1
  if (event.key === 'ArrowDown') active.value = active.value >= last ? 0 : active.value + 1
  else if (event.key === 'ArrowUp') active.value = active.value <= 0 ? last : active.value - 1
  else if (event.key === 'Enter') {
    const item = items.value[active.value]
    if (item) pick(item)
  } else if (event.key === 'Escape') typed.value = ''
  else return
  event.preventDefault()
  event.stopPropagation()
}

const icon = 'raised pressable relative flex size-11 shrink-0 items-center justify-center rounded-lg border border-key-edge bg-key active:bg-tap'
</script>

<template>
  <div class="flex min-w-0 items-center gap-2">
    <div class="relative min-w-0 flex-1" @focusin="focused = true" @focusout="focused = false">
      <SearchField
        v-model="typed"
        :label="t('find.searchPlaceholder')"
        :placeholder="t('find.searchPlaceholder')"
        :listbox="{ id: listId, expanded: open, ...(open ? { active: `${listId}-${active}` } : {}) }"
        @key="onKey"
      />
      <div v-if="open" class="ui-card absolute inset-x-0 top-full z-20 mt-1 max-h-[min(28rem,60dvh)] overflow-y-auto rounded-lg shadow-lg">
        <SearchSuggestions :id="listId" :items="items" :active="active" @pick="pick" @point="active = $event" />
      </div>
    </div>
    <button type="button" :class="icon" aria-haspopup="dialog" :aria-label="filters > 0 ? t('find.filtersOn', { n: filters }) : t('find.filters')" :title="t('find.filters')" @click="emit('filters')">
      <AppIcon name="filter" :size="20" />
      <span v-if="filters > 0" class="tabular absolute -top-1.5 -right-1.5 flex min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs leading-5 font-bold text-on-brand" aria-hidden="true">{{ filters }}</span>
    </button>
    <button v-if="exportable" type="button" :class="icon" aria-haspopup="dialog" :aria-label="t('find.export')" :title="t('find.export')" @click="emit('export')">
      <AppIcon name="download" :size="20" />
    </button>
  </div>
</template>
