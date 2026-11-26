<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { orderHasChanges } from '@core/orderChanges'
import { summarizeSentOrder } from '@core/ordering'

import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import type { PastOrder } from '../../model'
import CancelState from './CancelState.vue'
import OrderStatusChips from './OrderStatusChips.vue'

/**
 * One order in "Your orders". The whole row opens it: in the panel beside the list
 * on a desk, in a drawer on a phone or tablet.
 */
const props = defineProps<{
  order: PastOrder
  /** The row says its day: it is not under a heading that does. */
  showDay?: boolean
  desk: boolean
  selected: boolean
  expanded: boolean
}>()
const emit = defineEmits<{ open: [] }>()

const { t } = useI18n()
const format = useFormat()
const summary = computed(() => summarizeSentOrder(props.order))
</script>

<template>
  <li class="scroll-my-3 border-b border-line last:border-b-0">
    <!-- A phone: number and total, then what it is and where it stands, each wrapping when it must. Where the list is wide enough, one line of columns. -->
    <button
      type="button"
      class="ui-row pressable flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-3 text-left max-sm:px-3 @min-[45rem]/olist:grid"
      :class="[
        showDay ? '@min-[45rem]/olist:grid-cols-[6.5rem_minmax(0,1fr)_minmax(7.5rem,auto)_14.5rem]' : '@min-[45rem]/olist:grid-cols-[6.5rem_minmax(0,1fr)_minmax(7.5rem,auto)_9rem]',
        selected ? 'ui-chosen hc:outline-1 hc:-outline-offset-1 hc:outline-brand-text' : '',
      ]"
      :aria-pressed="desk ? selected : undefined"
      :aria-expanded="desk ? undefined : expanded"
      :aria-haspopup="desk ? undefined : 'dialog'"
      @click="emit('open')"
    >
      <span class="tabular text-base font-strong @min-[45rem]/olist:border-r @min-[45rem]/olist:border-line-strong">{{ order.reference }}</span>
      <span class="tabular ml-auto text-right text-lg @min-[45rem]/olist:order-3" :class="order.status === 'canceled' ? 'text-muted line-through' : 'font-strong'">{{ format.money(summary.total) }}</span>
      <span class="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1.5 @min-[45rem]/olist:contents">
        <span class="min-w-0 text-sm @min-[45rem]/olist:order-2">
          <template v-if="showDay"><span class="font-semibold whitespace-nowrap">{{ format.day(order.deliveryDate) }}</span>{{ t('order.summary.separator') }}</template>
          <span v-if="order.deliveryTime" class="font-semibold"><DeliveryTimeText :time="order.deliveryTime" />{{ t('order.summary.separator') }}</span>
          <span class="whitespace-nowrap text-muted">{{ t('order.summary.products', summary.productCount) }}</span>
          <span v-if="order.moved" class="block font-semibold text-waiting">{{ t('order.changes.day', { day: format.day(order.moved.from) }) }}</span>
          <!-- Who changed an order before it was sent matters while it is coming, not once it is past. -->
          <span v-if="order.chefChange && !showDay" class="block text-muted">
            {{ t('order.change.changedBy', { time: format.dateTime(order.chefChange.at), name: order.chefChange.by }) }}
          </span>
          <CancelState :order="order" />
          <span v-if="orderHasChanges(order)" class="block font-semibold text-waiting">{{ t('order.changes.notice') }}</span>
        </span>
        <OrderStatusChips class="ml-auto @min-[45rem]/olist:order-4" :status="order.status" />
      </span>
    </button>
  </li>
</template>
