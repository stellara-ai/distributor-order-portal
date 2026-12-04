<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { Suggestion } from '@core/orderSearch'

/**
 * What the typed text may mean, as a list to pick from, most exact first: the order and the invoice
 * of that number apart, the clients and locations by name, then everything holding the words. Each
 * row says what it is on the right, so "1070" as an order and as an invoice never read alike.
 * The desk's field moves through it with the arrow keys (`active`); a tap or a click picks.
 */
defineProps<{
  id: string
  items: readonly Suggestion[]
  /** The row the keyboard is on, chosen as any row is; none on a touch screen. */
  active?: number
}>()
const emit = defineEmits<{ pick: [suggestion: Suggestion]; point: [index: number] }>()
const { t } = useI18n()

function main(item: Suggestion): string {
  if (item.kind === 'order' || item.kind === 'invoice') return item.number
  if (item.kind === 'words') return t('find.allWith', { words: item.words })
  return item.name
}
function kind(item: Suggestion): string {
  return { order: t('find.kinds.order'), invoice: t('find.kinds.invoice'), client: t('find.kinds.client'), location: t('find.kinds.location'), words: '' }[item.kind]
}
</script>

<template>
  <ul :id="id" role="listbox" :aria-label="t('find.suggestions')" class="py-1">
    <li
      v-for="(item, index) in items"
      :id="`${id}-${index}`"
      :key="`${item.kind}-${index}`"
      role="option"
      :aria-selected="index === active"
      class="ui-row pressable flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2 active:bg-tap"
      :class="index === active ? 'ui-chosen' : 'hover:bg-well'"
      @pointerdown.prevent
      @pointermove="emit('point', index)"
      @click="emit('pick', item)"
    >
      <span class="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
        <span class="block" :class="item.kind === 'order' || item.kind === 'invoice' ? 'tabular font-strong' : item.kind === 'words' ? 'text-muted' : 'font-semibold'">{{ main(item) }}</span>
        <span v-if="item.kind === 'location' && item.clientName" class="block truncate text-sm text-muted">{{ item.clientName }}</span>
      </span>
      <span v-if="item.kind !== 'words'" class="shrink-0 text-sm text-muted">{{ kind(item) }}</span>
    </li>
  </ul>
</template>
