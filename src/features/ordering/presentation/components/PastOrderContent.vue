<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'

import AppIcon from '@/shared/AppIcon.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import type { PastOrder } from '../../model'
import CancelState from './CancelState.vue'
import OrderStatusChips from './OrderStatusChips.vue'
import PastOrderLines from './PastOrderLines.vue'

/** One of "Your orders" in full: what it holds, and what the chef may do with it. */
defineProps<{
  order: PastOrder
  headingId: string
  photos: ReadonlyMap<string, string>
  changing: boolean
  canChange: boolean
  canOrderAgain: boolean
  withdrawFailed: boolean
}>()
const emit = defineEmits<{ change: []; withdraw: []; orderAgain: [] }>()

const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <div class="flex min-h-0 flex-col">
    <header class="shrink-0 border-b border-line px-5 pt-4 pb-3 max-sm:px-4">
      <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h2 :id="headingId" class="text-2xl font-strong [overflow-wrap:anywhere]">{{ t('order.number', { reference: order.reference }) }}</h2>
        <div class="flex items-center gap-2">
          <OrderStatusChips :status="order.status" />
          <slot name="close" />
        </div>
      </div>
      <p class="mt-1 text-base">
        {{ format.day(order.deliveryDate) }}<template v-if="order.deliveryTime">{{ t('order.summary.separator') }}<DeliveryTimeText :time="order.deliveryTime" /></template>
      </p>
      <p class="text-sm text-muted">{{ t('order.sentOn', { time: format.dateTime(order.sentAt) }) }}</p>
      <p class="text-sm text-muted [overflow-wrap:anywhere]">{{ t('order.sentBy', { name: order.placedBy.name }) }}</p>
      <!-- When it was delivered: marked by the driver or the office, or the invoice signed. -->
      <p v-if="order.status === 'delivered' && order.deliveredAt" class="text-sm text-muted">{{ t('order.deliveredOn', { time: format.dateTime(order.deliveredAt) }) }}</p>
      <p v-if="order.moved" class="text-sm font-semibold text-waiting">{{ t('order.changes.day', { day: format.day(order.moved.from) }) }}</p>
      <p v-if="order.chefChange" class="text-sm text-muted">
        {{ t('order.change.changedBy', { time: format.dateTime(order.chefChange.at), name: order.chefChange.by }) }}
      </p>
      <CancelState :order="order" />
    </header>
    <PastOrderLines :order="order" :photos="photos" class="flex-auto px-5 py-2 max-sm:px-4" />
    <div class="flex shrink-0 flex-col gap-2 border-t border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <button
        v-if="canChange"
        type="button"
        class="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 font-normal text-on-brand active:bg-brand-press hc:font-semibold"
        @click="emit('change')"
      >
        <AppIcon name="edit" :size="20" />
        <span>{{ changing ? t('order.change.resume') : t('order.change.start') }}</span>
      </button>
      <button
        v-if="cancelAsked(order)"
        type="button"
        class="pressable flex min-h-12 w-full items-center justify-center rounded-lg border border-brand-edge bg-chosen px-4 font-normal text-brand-text active:bg-brand-tint hc:font-semibold"
        @click="emit('withdraw')"
      >
        {{ t('order.cancel.withdraw') }}
      </button>
      <p v-if="withdrawFailed && cancelAsked(order)" class="text-center text-sm font-semibold text-problem" role="alert">{{ t('order.cancel.failed') }}</p>
      <button
        type="button"
        class="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border px-4 font-normal disabled:opacity-60 hc:font-semibold"
        :class="canChange ? 'border-edge bg-chosen text-ink active:bg-tap' : 'border-brand bg-brand text-on-brand active:bg-brand-press'"
        :disabled="!canOrderAgain"
        @click="emit('orderAgain')"
      >
        <AppIcon name="repeat" :size="20" />
        <span>{{ t('order.orderAgain') }}</span>
      </button>
    </div>
  </div>
</template>
