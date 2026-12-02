<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * What a search shows when it found nothing exact: that it found nothing, the products it may have
 * meant as short lines (a tap searches for that one, so it shows with its own controls), and asking
 * the office for what was typed. Short, so all of it stays above a phone's keyboard; the products
 * it may have meant come first, so a typo is seen before it becomes a request the office must price.
 */
defineProps<{
  query: string
  /** Nothing in the list matches at all; otherwise it matched only inside a word. */
  none: boolean
  suggestions: readonly { id: string; name: string; unit: string; price: string }[]
  disabled: boolean
}>()
const emit = defineEmits<{ pick: [id: string]; ask: [] }>()
const { t } = useI18n()
</script>

<template>
  <section class="px-4 pt-3 pb-5 desk:px-0" aria-live="polite">
    <p class="font-semibold [overflow-wrap:anywhere]">
      <template v-if="none">{{ t('order.noMatches', { query }) }}</template>
      <template v-if="suggestions.length > 0">{{ none ? ' ' : '' }}{{ t('order.didYouMean') }}</template>
    </p>
    <ul v-if="suggestions.length > 0" class="ui-card mt-2 divide-y divide-line overflow-hidden rounded-lg">
      <li v-for="suggestion in suggestions" :key="suggestion.id">
        <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left active:bg-tap" @click="emit('pick', suggestion.id)">
          <span class="min-w-0 flex-1">
            <span class="block font-semibold leading-snug [overflow-wrap:anywhere]">{{ suggestion.name }}</span>
            <span class="tabular block text-sm leading-snug text-muted">{{ suggestion.unit }}{{ t('order.summary.separator') }}{{ suggestion.price }}</span>
          </span>
          <AppIcon name="chevron-right" :size="20" class="shrink-0 text-muted" />
        </button>
      </li>
    </ul>
    <button
      type="button"
      class="raised pressable mt-3 flex min-h-12 w-full items-center gap-2 rounded-lg border border-key-edge bg-key px-4 py-2 text-left font-semibold active:bg-tap disabled:opacity-60 sm:w-auto"
      :disabled="disabled"
      @click="emit('ask')"
    >
      <AppIcon name="note" :size="20" />
      <span class="min-w-0 [overflow-wrap:anywhere]">{{ t('order.request.ask', { text: query }) }}</span>
    </button>
    <p class="mt-1.5 text-sm text-muted">{{ t('order.request.explain') }}</p>
  </section>
</template>
