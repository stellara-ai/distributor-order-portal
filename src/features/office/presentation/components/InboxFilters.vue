<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { IsoDate } from '@core/ordering'

import type { OfficeOrder } from '../../model'
import { filterOrders, type InboxFilter, inboxFilters, isLate } from './inbox'

/**
 * Which orders the list shows, each choice with its count. Needs a look also says,
 * in red, how many of its orders are late, so they are seen without opening it.
 * Scrolls sideways on a narrow phone.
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
    class="flex gap-1 overflow-x-auto overscroll-x-contain rounded-xl bg-well p-1 [scrollbar-width:none]"
    role="group"
    :aria-label="t('office.filters.label')"
  >
    <button
      v-for="choice in inboxFilters"
      :key="choice"
      type="button"
      class="pressable flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.9375rem] font-semibold whitespace-nowrap"
      :class="filter === choice ? 'bg-ground text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)]' : 'text-muted active:bg-line'"
      :aria-pressed="filter === choice"
      @click="filter = choice"
    >
      <span>{{ label(choice) }}</span>
      <span class="tabular rounded-full bg-line px-1.5 text-xs font-bold text-ink">{{ filterOrders(orders, choice, today).length }}</span>
      <span v-if="choice === 'needsLook' && lateCount() > 0" class="tabular rounded-full bg-problem-tint px-1.5 text-xs font-bold text-problem">
        {{ t('office.filters.late', lateCount()) }}
      </span>
    </button>
  </div>
</template>
