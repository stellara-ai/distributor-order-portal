<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'
import { orderHasChanges } from '@core/orderChanges'
import { summarizeSentOrder } from '@core/ordering'

import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import type { OrderStatus, PastOrder } from '../../model'
import CancelState from './CancelState.vue'
import PastOrderLines from './PastOrderLines.vue'
import { useOrderLocked } from '../views/sendState'

/**
 * One order in "Your orders". On a phone it opens in place to show its products;
 * on a desk the whole row selects it for the panel beside the list.
 * Until the office confirms it, an order can be changed.
 */
const props = defineProps<{ order: PastOrder; desk: boolean; expanded: boolean; selected: boolean; changing: boolean; canChange: boolean; /** Any order is being changed: ordering another again waits. */ busy: boolean; withdrawFailed: boolean }>()
const emit = defineEmits<{ toggle: []; select: []; orderAgain: []; change: []; withdraw: [] }>()
// An order whose send is being settled cannot be replaced; the frame above says why.
const locked = useOrderLocked()

const { t } = useI18n()
const format = useFormat()
const summary = computed(() => summarizeSentOrder(props.order))

const statusStyle: Record<OrderStatus, string> = {
  sent: 'text-new hc:bg-new-tint',
  confirmed: 'text-ok hc:bg-ok-tint',
  delivered: 'text-ink hc:bg-well',
  canceled: 'text-muted hc:bg-well',
}

const statusIcon: Record<OrderStatus, IconName> = { sent: 'send', confirmed: 'check', delivered: 'truck', canceled: 'close' }

// A delivered order is invoiced too, and says both.
const statuses = computed<OrderStatus[]>(() => (props.order.status === 'delivered' ? ['confirmed', 'delivered'] : [props.order.status]))

function statusLabel(status: OrderStatus): string {
  if (status === 'sent') return t('order.status.sent')
  if (status === 'confirmed') return t('order.status.confirmed')
  return status === 'delivered' ? t('order.status.delivered') : t('order.status.canceled')
}
</script>

<template>
  <li class="scroll-my-3 border-b border-line" :class="selected ? 'rounded-xl border-transparent bg-brand-tint hc:rounded-none hc:border-line hc:outline-1 hc:-outline-offset-1 hc:outline-brand-text' : ''">
    <component
      :is="desk ? 'button' : 'div'"
      :type="desk ? 'button' : undefined"
      class="block w-full px-4 py-3.5 text-left desk:px-3"
      :class="desk ? ['pressable cursor-pointer active:bg-well', selected ? '' : 'hover:bg-well'] : ''"
      :aria-pressed="desk ? selected : undefined"
      @click="desk && emit('select')"
    >
      <span class="block text-lg font-bold">{{ t('order.forDay', { day: format.day(order.deliveryDate) }) }}</span>
      <span v-if="order.deliveryTime" class="block text-base font-semibold"><DeliveryTimeText :time="order.deliveryTime" /></span>
      <span class="block text-sm text-muted">
        {{ t('order.sentAt', { reference: order.reference, time: format.dateTime(order.sentAt) }) }}
      </span>
      <span v-if="order.moved" class="block text-sm font-semibold text-waiting">{{ t('order.changes.day', { day: format.day(order.moved.from) }) }}</span>
      <span v-if="order.chefChange" class="block text-sm text-muted">
        {{ t('order.change.changedBy', { time: format.dateTime(order.chefChange.at), name: order.chefChange.by }) }}
      </span>
      <CancelState :order="order" />
      <span v-if="orderHasChanges(order)" class="block text-sm font-semibold text-waiting">{{ t('order.changes.notice') }}</span>
      <span class="tabular mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="text-sm text-muted">{{ t('order.summary.products', summary.productCount) }}</span>
        <span class="text-lg" :class="order.status === 'canceled' ? 'text-muted line-through' : 'font-bold'">{{ format.money(summary.total) }}</span>
        <span class="ml-auto flex flex-col items-end gap-0.5">
          <span class="flex flex-wrap justify-end gap-x-3 gap-y-1 hc:gap-x-1">
            <span
              v-for="status in statuses"
              :key="status"
              class="inline-flex items-center gap-1 rounded-full py-1 text-sm font-semibold hc:px-2.5 whitespace-nowrap"
              :class="statusStyle[status]"
            >
              <AppIcon :name="statusIcon[status]" :size="16" class="shrink-0" />
              <span>{{ statusLabel(status) }}</span>
            </span>
          </span>
          <!-- When it was delivered: marked by the driver or the office, or the invoice signed. -->
          <span v-if="order.status === 'delivered' && order.deliveredAt" class="text-sm font-normal whitespace-nowrap text-muted">
            {{ format.dateTime(order.deliveredAt) }}
          </span>
        </span>
      </span>
    </component>

    <div v-if="!desk" class="px-4 pb-3.5">
      <button
        v-if="canChange"
        type="button"
        class="pressable mb-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-brand-edge bg-ground px-2 font-semibold text-brand-text active:bg-brand-tint"
        @click="emit('change')"
      >
        <AppIcon name="edit" :size="20" />
        <span>{{ changing ? t('order.change.resume') : t('order.change.start') }}</span>
      </button>
      <button
        v-if="cancelAsked(order)"
        type="button"
        class="pressable mb-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-brand-edge bg-ground px-2 font-semibold text-brand-text active:bg-brand-tint"
        @click="emit('withdraw')"
      >
        {{ t('order.cancel.withdraw') }}
      </button>
      <p v-if="withdrawFailed && cancelAsked(order)" class="mb-2 text-center text-sm font-semibold text-problem" role="alert">{{ t('order.cancel.failed') }}</p>
      <!-- Two equal halves keep both buttons on one line, in Spanish too; the narrowest phone at the largest text stacks them. -->
      <div class="grid grid-cols-2 gap-2 @max-[17rem]/app:grid-cols-1">
        <button
          type="button"
          class="pressable flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 font-semibold whitespace-nowrap disabled:opacity-60"
          :class="canChange ? 'border border-key-edge bg-key active:bg-tap' : 'border border-brand-edge bg-ground text-brand-text active:bg-brand-tint'"
          :disabled="locked || busy"
          @click="emit('orderAgain')"
        >
          <AppIcon name="repeat" :size="20" class="shrink-0" />
          <span>{{ t('order.orderAgain') }}</span>
        </button>
        <button
          type="button"
          class="pressable flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-lg border border-key-edge bg-key px-2 font-semibold whitespace-nowrap active:bg-tap"
          :aria-expanded="expanded"
          @click="emit('toggle')"
        >
          <!-- The arrow and aria-expanded say whether it is open; one short label fits beside "Order again". -->
          <span>{{ t('order.showProducts') }}</span>
          <AppIcon :name="expanded ? 'chevron-down' : 'chevron-right'" :size="18" />
        </button>
      </div>
      <PastOrderLines v-if="expanded" :order="order" class="mt-3" />
    </div>
  </li>
</template>
