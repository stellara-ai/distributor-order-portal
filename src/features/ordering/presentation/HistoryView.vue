<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import type { Thousandths } from '@core/money'
import { summarizeOrder } from '@core/ordering'

import { useFormat } from '@/app/format'
import type { AppLocale } from '@/app/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { useHistoryQuery } from '../data/queries'
import type { OrderStatus, PastOrder } from '../model'
import ListStatus from './ListStatus.vue'
import OrderLayout from './OrderLayout.vue'
import { useOrder } from './useOrder'

const { t, locale } = useI18n()
const router = useRouter()
const format = useFormat()
const order = useOrder()
const history = useHistoryQuery(order.locationId)

const open = ref<string>()
const pending = ref<PastOrder>()
const confirm = ref<HTMLDialogElement>()

const orders = computed(() => history.data.value ?? [])

const statusStyle: Record<OrderStatus, string> = {
  sent: 'bg-waiting-tint text-waiting',
  confirmed: 'bg-ok-tint text-ok',
  delivered: 'bg-well text-ink',
}

function statusLabel(status: OrderStatus): string {
  if (status === 'sent') return t('order.status.sent')
  if (status === 'confirmed') return t('order.status.confirmed')
  return t('order.status.delivered')
}

function orderAgain(past: PastOrder) {
  if (order.isEmpty.value) apply(past)
  else {
    pending.value = past
    confirm.value?.showModal()
  }
}

function apply(past: PastOrder) {
  const locationId = order.locationId.value
  if (!locationId) return
  // A product the business no longer lists is left out.
  const quantities: Record<string, Thousandths> = {}
  for (const line of past.lines) {
    if (order.productsById.value.has(line.productId)) quantities[line.productId] = line.quantity
  }
  order.drafts.replaceQuantities(locationId, quantities)
  confirm.value?.close()
  router.push({ name: 'order-usual' })
}
</script>

<template>
  <OrderLayout
    :title="t('order.historyTitle')"
    :back="{ name: 'order-usual' }"
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <ListStatus v-if="history.isPending.value || history.isError.value" :failed="history.isError.value" @retry="history.refetch()" />
    <p v-else-if="orders.length === 0" class="px-4 py-12 text-center text-muted">{{ t('order.historyEmpty') }}</p>
    <ul v-else>
      <li v-for="past in orders" :key="past.reference" class="border-b border-line px-4 py-4 lg:px-3">
        <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div class="min-w-0">
            <p class="text-lg font-bold">{{ t('order.forDay', { day: format.day(past.deliveryDate) }) }}</p>
            <p class="text-sm text-muted">
              {{ t('order.sentAt', { reference: past.reference, time: format.dateTime(past.sentAt) }) }}
            </p>
          </div>
          <span class="rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap" :class="statusStyle[past.status]">
            {{ statusLabel(past.status) }}
          </span>
        </div>
        <p class="tabular mt-2 flex flex-wrap items-baseline gap-x-3">
          <span class="text-sm text-muted">{{ t('order.summary.products', summarizeOrder(past.lines).productCount) }}</span>
          <span class="text-lg font-bold">{{ format.money(summarizeOrder(past.lines).total) }}</span>
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            class="pressable flex h-11 items-center gap-2 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press"
            @click="orderAgain(past)"
          >
            <AppIcon name="repeat" :size="20" />
            <span>{{ t('order.orderAgain') }}</span>
          </button>
          <button
            type="button"
            class="pressable flex h-11 items-center gap-1 rounded-lg border border-line px-4 font-semibold active:bg-well"
            :aria-expanded="open === past.reference"
            @click="open = open === past.reference ? undefined : past.reference"
          >
            <span>{{ open === past.reference ? t('order.hideProducts') : t('order.showProducts') }}</span>
            <AppIcon :name="open === past.reference ? 'chevron-down' : 'chevron-right'" :size="18" />
          </button>
        </div>
        <ul v-if="open === past.reference" class="mt-3 rounded-lg bg-well px-3 py-2">
          <li v-for="line in past.lines" :key="line.productId" class="flex gap-3 py-1 text-sm">
            <span class="tabular w-12 shrink-0 text-right font-bold">{{ format.quantity(line.quantity) }}</span>
            <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {{ line.name[locale as AppLocale] }}
              <span class="text-muted">{{ line.unit[locale as AppLocale] }}</span>
            </span>
          </li>
          <li v-for="request in past.requests" :key="request.id" class="flex gap-3 py-1 text-sm">
            <span class="tabular w-12 shrink-0 text-right font-bold">{{ format.quantity(request.quantity) }}</span>
            <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ request.text }}</span>
          </li>
        </ul>
      </li>
    </ul>

    <dialog
      ref="confirm"
      class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-ground p-5 text-ink backdrop:bg-black/55"
      :aria-label="t('order.replaceTitle')"
    >
      <h2 class="text-lg font-bold">{{ t('order.replaceTitle') }}</h2>
      <p class="mt-2 text-muted">{{ t('order.replaceBody', order.summary.value.productCount) }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <button
          type="button"
          class="pressable h-12 rounded-xl bg-brand font-bold text-on-brand active:bg-brand-press"
          @click="pending && apply(pending)"
        >
          {{ t('order.replaceConfirm') }}
        </button>
        <button type="button" class="pressable h-12 rounded-xl border border-line-strong font-semibold active:bg-well" @click="confirm?.close()">
          {{ t('order.keepCurrent') }}
        </button>
      </div>
    </dialog>
  </OrderLayout>
</template>
