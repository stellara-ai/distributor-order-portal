<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'

import AppIcon from '@/shared/AppIcon.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import type { PastOrder } from '../../model'
import CancelState from './CancelState.vue'
import PastOrderLines from './PastOrderLines.vue'

/** On a desk, the order chosen in "Your orders", beside the list. */
defineProps<{ order: PastOrder; changing: boolean; canChange: boolean; canOrderAgain: boolean; withdrawFailed: boolean }>()
const emit = defineEmits<{ change: []; withdraw: []; orderAgain: [] }>()

const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <section
    class="flex min-h-72 flex-col rounded-lg border border-line bg-ground"
    :aria-label="t('order.forDay', { day: format.day(order.deliveryDate) })"
  >
    <div class="shrink-0 border-b border-line px-4 py-3">
      <h2 class="text-lg font-bold">{{ t('order.forDay', { day: format.day(order.deliveryDate) }) }}</h2>
      <p v-if="order.deliveryTime" class="font-semibold"><DeliveryTimeText :time="order.deliveryTime" /></p>
      <p class="text-sm text-muted">
        {{ t('order.sentAt', { reference: order.reference, time: format.dateTime(order.sentAt) }) }}
      </p>
      <p v-if="order.moved" class="text-sm font-semibold text-waiting">{{ t('order.changes.day', { day: format.day(order.moved.from) }) }}</p>
      <p v-if="order.chefChange" class="text-sm text-muted">
        {{ t('order.change.changedBy', { time: format.dateTime(order.chefChange.at), name: order.chefChange.by }) }}
      </p>
      <CancelState :order="order" />
    </div>
    <PastOrderLines :order="order" class="px-4 py-2" />
    <div class="flex shrink-0 flex-col gap-2 border-t border-line p-3">
      <button
        v-if="canChange"
        type="button"
        class="pressable flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-brand-edge bg-chosen px-4 font-normal hc:font-semibold text-brand-text active:bg-brand-tint"
        @click="emit('change')"
      >
        <AppIcon name="edit" :size="20" />
        <span>{{ changing ? t('order.change.resume') : t('order.change.start') }}</span>
      </button>
      <button
        v-if="cancelAsked(order)"
        type="button"
        class="pressable flex min-h-11 w-full items-center justify-center rounded-lg border border-brand-edge bg-chosen px-4 font-normal hc:font-semibold text-brand-text active:bg-brand-tint"
        @click="emit('withdraw')"
      >
        {{ t('order.cancel.withdraw') }}
      </button>
      <p v-if="withdrawFailed && cancelAsked(order)" class="text-center text-sm font-semibold text-problem" role="alert">{{ t('order.cancel.failed') }}</p>
      <button
        type="button"
        class="pressable flex h-11 w-full items-center justify-center gap-2 rounded-lg px-4 font-semibold disabled:opacity-60"
        :class="canChange ? 'border border-key-edge bg-key active:bg-tap' : 'border border-brand-edge bg-chosen text-brand-text active:bg-brand-tint'"
        :disabled="!canOrderAgain"
        @click="emit('orderAgain')"
      >
        <AppIcon name="repeat" :size="20" />
        <span>{{ t('order.orderAgain') }}</span>
      </button>
    </div>
  </section>
</template>
