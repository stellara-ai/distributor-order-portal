<script setup lang="ts">
import type { InvoiceStanding } from '@core/payments'
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import { cancelAsked } from '@core/cancelRequest'
import { summarizeSentOrder } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import DeliveryRecords from '@/shared/DeliveryRecords.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import OrderTimeline from '@/shared/OrderTimeline.vue'
import { deliveryProblems } from '@/shared/orderTimeline'
import { useFormat } from '@/shared/format'
import type { InvoiceLinkState } from '@/shared/invoiceLink'
import type { HistoryRecord } from '@/shared/orderHistory'
import InvoiceLink from '@/shared/InvoiceLink.vue'
import type { PastOrder } from '../../model'
import InvoiceStandingLine from './InvoiceStandingLine.vue'
import OrderStatusChips from './OrderStatusChips.vue'
import PastOrderLines from './PastOrderLines.vue'
import ProblemTags from './ProblemTags.vue'

/**
 * One of "Your orders" in full. Its number, status, total and buttons stay in view; when it
 * was sent, by whom, its products and its note scroll between them.
 */
const props = defineProps<{
  order: PastOrder
  headingId: string
  photos: ReadonlyMap<string, string>
  changing: boolean
  canChange: boolean
  canOrderAgain: boolean
  /** The person may order at this location at all; where they may only view, Order again is not offered. */
  mayOrder?: boolean
  withdrawFailed: boolean
  withdrawing: boolean
  /** A link to the signature on its invoice. */
  signature?: string
  invoice?: InvoiceLinkState
  /** Its recorded steps, where read. */
  records?: readonly HistoryRecord[]
  /** Its star, where the person may order: on when it is a favorite of the location; scheduled when it has days. */
  star?: { on: boolean; scheduled: boolean }
  /** Where its invoice stands with money, when the business lets the location's people see it. */
  standing?: InvoiceStanding
}>()
const emit = defineEmits<{ change: []; withdraw: []; orderAgain: []; readInvoice: []; star: [] }>()
const unstarSheet = useTemplateRef('unstarSheet')

/** Taking the star off a favorite with days takes its days too: asked first. */
function starTapped() {
  if (props.star?.on && props.star.scheduled) unstarSheet.value?.open()
  else emit('star')
}

const { t } = useI18n()
const format = useFormat()
const summary = computed(() => summarizeSentOrder(props.order))
</script>

<template>
  <div class="flex min-h-0 flex-col">
    <header class="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-5 py-3 max-sm:px-4 max-sm:py-1.5">
      <!-- As the office shows it: the word faint, the number the thing to read. -->
      <h2 :id="headingId" class="tabular text-2xl font-strong [overflow-wrap:anywhere] max-sm:text-xl"><span class="text-base font-normal text-faint">{{ t('order.numberWord') }}</span> {{ order.reference }}</h2>
      <div class="ml-auto flex items-center gap-2">
        <button
          v-if="star"
          type="button"
          class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-well"
          :class="star.on ? 'text-brand-text' : 'text-muted'"
          :aria-pressed="star.on"
          :aria-label="t('favorites.star')"
          data-vaul-no-drag
          @click="starTapped"
        >
          <AppIcon name="bookmark" :size="22" :filled="star.on" :class="star.on ? 'text-brand-text' : ''" />
        </button>
        <OrderStatusChips :status="order.status" />
        <slot name="close" />
      </div>
    </header>
    <div class="scroll-fade min-h-0 flex-auto overflow-y-auto overscroll-contain py-3 pr-[calc(1.25rem-var(--scroll-lane))] pl-5 [scrollbar-gutter:stable] max-sm:py-2 max-sm:pr-[calc(1rem-var(--scroll-lane))] max-sm:pl-4">
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-base">
        <span><span class="text-muted">{{ t('order.timeline.delivery') }}</span>{{ ' ' }}<span class="font-semibold">{{ format.day(order.deliveryDate) }}<template v-if="order.deliveryTime">{{ t('order.summary.separator') }}<DeliveryTimeText :time="order.deliveryTime" /></template></span></span>
        <ProblemTags :problems="deliveryProblems(order)" />
      </p>
      <PastOrderLines :order="order" :photos="photos" class="mt-2 border-t border-line" />
      <!-- What happened to it, and the signature, come last: the products are what people open an order for. -->
      <div class="mt-2 space-y-2 border-t border-line pt-3">
        <DeliveryRecords v-if="order.signed" :records="order.signed" :signature="signature" details />
        <OrderTimeline :order="order" :records="records" />
      </div>
    </div>
    <div class="flex shrink-0 flex-col gap-2 border-t border-line-strong px-5 pt-3 pb-4 max-sm:px-4 max-sm:pt-2 max-sm:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
      <p class="flex items-baseline justify-between gap-3">
        <span class="text-sm text-muted">{{ t('order.summary.products', summary.productCount) }}</span>
        <span class="tabular text-xl" :class="order.status === 'canceled' ? 'text-muted line-through' : 'font-strong'">{{ format.money(summary.total) }}</span>
      </p>
      <InvoiceStandingLine v-if="standing" :standing="standing" />
      <!-- Side by side, as below. -->
      <div v-if="invoice || order.maySign" class="grid gap-2" :class="invoice && order.maySign ? 'grid-cols-2 @max-[17rem]/app:grid-cols-1' : ''">
        <InvoiceLink v-if="invoice" :invoice="invoice" @retry="emit('readInvoice')" />
        <RouterLink
          v-if="order.maySign"
          :to="{ name: 'order-sign', params: { reference: order.reference } }"
          class="raised pressable flex min-h-12 w-full items-center justify-center rounded-lg border border-brand-edge bg-chosen px-4 text-brand-text active:bg-brand-tint hc:font-semibold"
        >
          {{ t('signing.sign') }}
        </RouterLink>
      </div>
      <AsyncButton
        v-if="cancelAsked(order)"
        class="raised pressable flex min-h-12 w-full items-center justify-center rounded-lg border border-brand-edge bg-chosen px-4 font-normal text-brand-text active:bg-brand-tint hc:font-semibold disabled:opacity-60"
        :busy="withdrawing"
        :label="t('order.cancel.withdraw')"
        :busy-label="t('common.saving')"
        @click="emit('withdraw')"
      />
      <p v-if="withdrawFailed && cancelAsked(order)" class="text-center text-sm font-semibold text-problem" role="alert">{{ t('order.cancel.failed') }}</p>
      <!-- Side by side; the narrowest phone at the largest text stacks them. -->
      <div v-if="canChange || mayOrder !== false" class="grid gap-2" :class="canChange && mayOrder !== false ? 'grid-cols-2 @max-[17rem]/app:grid-cols-1' : ''">
        <button
          v-if="canChange"
          type="button"
          class="raised pressable flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-lg bg-brand px-2 font-normal text-on-brand active:bg-brand-press hc:font-semibold"
          :aria-label="changing ? t('order.change.resume') : t('order.change.start')"
          @click="emit('change')"
        >
          <AppIcon name="edit" :size="20" class="shrink-0" />
          <span>{{ changing ? t('order.change.resumeShort') : t('order.change.startShort') }}</span>
        </button>
        <button
          v-if="mayOrder !== false"
          type="button"
          class="raised pressable flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-lg border px-2 font-normal disabled:opacity-60 hc:font-semibold"
          :class="canChange ? 'border-edge bg-chosen text-ink active:bg-tap' : 'border-brand bg-brand text-on-brand active:bg-brand-press'"
          :disabled="!canOrderAgain"
          @click="emit('orderAgain')"
        >
          <AppIcon name="repeat" :size="20" class="shrink-0" />
          <span>{{ t('order.orderAgain') }}</span>
        </button>
      </div>
    </div>
    <ConfirmSheet ref="unstarSheet" :title="t('favorites.unstarTitle')" :body="t('favorites.unstarBody')" :action-label="t('favorites.unstar')" :safe-label="t('favorites.keep')" @confirm="emit('star')" />
  </div>
</template>
