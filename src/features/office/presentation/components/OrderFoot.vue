<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import DeliveryRecords from '@/shared/DeliveryRecords.vue'
import type { HistoryRecord } from '@/shared/orderHistory'
import OrderTimeline from '@/shared/OrderTimeline.vue'
import { useShownAfter } from '@/shared/useShownAfter'
import type { OfficeOrder } from '../../model'
import LookNotice from './LookNotice.vue'
import type { LookHandling } from './lookHandling'

/**
 * The foot of an order, after its lines: what happened to it, then the signature. The history shows
 * whole once its recorded steps are read (grey rows if that takes a moment), so no step appears on
 * its own later; the signature comes last, in a frame kept from the start, so nothing pushes the
 * page as it arrives.
 */
const { t } = useI18n()
const props = defineProps<{
  order: OfficeOrder
  records?: readonly HistoryRecord[]
  /** Its recorded steps are being read. */
  historyLoading?: boolean
  /** A link to the signature on its invoice. */
  signature?: string
  /** Marking what it needed looked at handled. */
  look: LookHandling
}>()
const emit = defineEmits<{ handled: [] }>()

/** Grey rows only once the wait lasts, as everywhere. */
const waiting = useShownAfter(() => props.historyLoading === true)
const pulse = 'animate-pulse rounded-lg bg-well motion-reduce:animate-none'
</script>

<template>
  <div class="mt-6 space-y-2 border-t border-line pt-4">
    <h3 class="text-base leading-tight font-strong" aria-hidden="true">{{ t('order.timeline.label') }}</h3>
    <div v-if="historyLoading" class="min-h-24" aria-hidden="true">
      <template v-if="waiting">
        <div v-for="row in 2" :key="row" class="flex items-center gap-3 py-2">
          <span class="size-9 shrink-0" :class="pulse" />
          <span class="h-4 flex-1" :class="pulse" />
        </div>
      </template>
    </div>
    <OrderTimeline v-else :order="order" :records="records" />
    <DeliveryRecords v-if="order.signed" :records="order.signed" :signature="signature" :new-name="order.newSigner" :new-name-untold="order.newSignerUntold" details />
    <LookNotice :order="order" :look="look" @handled="emit('handled')" />
  </div>
</template>
