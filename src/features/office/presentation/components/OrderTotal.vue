<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { summarizeSentOrder } from '@core/ordering'

import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import { totalIsPartial } from './inbox'

/** What the order comes to, beside the button that invoices it, so it is never scrolled out of sight. */
const props = defineProps<{ order: OfficeOrder }>()

const { t } = useI18n()
const format = useFormat()
const summary = computed(() => summarizeSentOrder(props.order))
const canceled = computed(() => props.order.status === 'canceled')
</script>

<template>
  <p class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
    <span class="text-sm text-muted">
      {{ t('office.columns.total') }}
      <template v-if="totalIsPartial(order) && !canceled">{{ t('office.soFar') }}</template>
    </span>
    <!-- A canceled order's total is not money coming in. -->
    <span class="tabular ml-auto text-2xl leading-tight wider:text-[1.75rem]" :class="canceled ? 'text-muted line-through' : 'font-strong'">{{ format.money(summary.total) }}</span>
  </p>
</template>
