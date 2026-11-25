<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { IsoDate } from '@core/ordering'

import type { OfficeOrder } from '../../model'
import { filterOrders, type InboxFilter, inboxFilters, isLate } from './inbox'

/**
 * Which orders the list shows, each choice with its count. Needs a look also says,
 * in red, how many of its orders are late, so they are seen without opening it.
 * Two rows of two on a phone; one row where there is room.
 */
const props = defineProps<{ orders: OfficeOrder[]; today: IsoDate | undefined }>()
const filter = defineModel<InboxFilter>({ required: true })

const { t } = useI18n()

function lateCount(): number {
  return props.orders.filter((order) => isLate(order, props.today)).length
}

function label(choice: InboxFilter): string {
  if (choice === 'ready') return t('office.filters.ready')
  if (choice === 'needsLook') return t('office.filters.needsLook')
  if (choice === 'confirmed') return t('office.filters.confirmed')
  return t('office.filters.all')
}
</script>

<template>
  <div
    class="ui-segmented grid grid-cols-2 gap-1 rounded-lg p-1 @min-[36rem]/app:flex"
    role="group"
    :aria-label="t('office.filters.label')"
  >
    <button
      v-for="choice in inboxFilters"
      :key="choice"
      type="button"
      class="pressable flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-x-1.5 rounded-lg px-2 py-1 text-[0.9375rem] font-semibold whitespace-nowrap @min-[36rem]/app:px-3"
      :class="filter === choice ? 'bg-thumb text-ink shadow-chosen' : 'text-muted hover:text-ink active:bg-tap'"
      :aria-pressed="filter === choice"
      @click="filter = choice"
    >
      <span>{{ label(choice) }}</span>
      <span class="tabular rounded-lg text-center text-xs leading-5 font-semibold text-muted hc:min-w-5 hc:bg-tap hc:px-1.5 hc:text-ink">{{ filterOrders(orders, choice, today).length }}</span>
      <span v-if="choice === 'needsLook' && lateCount() > 0" class="tabular rounded-lg text-xs leading-5 font-semibold text-problem hc:bg-problem-tint hc:px-1.5">
        {{ t('office.filters.late', lateCount()) }}
      </span>
    </button>
  </div>
</template>
