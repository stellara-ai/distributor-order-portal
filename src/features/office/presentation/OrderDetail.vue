<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { lineAmount } from '@core/money'
import { summarizeOrder } from '@core/ordering'

import { useFormat } from '@/app/format'
import type { AppLocale } from '@/app/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import type { OfficeOrder } from '../model'
import { orderNotes } from './inbox'
import OfficeStatusChip from './OfficeStatusChip.vue'

/**
 * One order as the office reads it, the same on a phone and a desk: where it goes
 * and when, what needs a look, then every line with its price and amount.
 */
const props = defineProps<{ order: OfficeOrder; deliveryLabel: string }>()

const { t, locale } = useI18n()
const format = useFormat()

const summary = computed(() => summarizeOrder(props.order.lines))
const notes = computed(() => orderNotes(props.order))
const requests = computed(() => props.order.requests.filter((request) => request.quantity > 0))
const lang = computed(() => locale.value as AppLocale)
</script>

<template>
  <article :aria-labelledby="`order-${order.reference}`">
    <header class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
      <div class="min-w-0">
        <h2 :id="`order-${order.reference}`" class="text-2xl leading-tight font-bold [overflow-wrap:anywhere]">
          {{ order.location.name }}
        </h2>
        <p class="text-muted [overflow-wrap:anywhere]">
          {{ order.location.clientName }}{{ t('order.summary.separator') }}{{ t('office.orderRef', { reference: order.reference }) }}
        </p>
        <p class="text-sm text-muted">{{ t('office.sent', { time: format.dateTime(order.sentAt) }) }}</p>
      </div>
      <OfficeStatusChip :status="order.status" class="mt-1" />
    </header>

    <dl class="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
      <div>
        <dt class="text-xs font-semibold text-muted uppercase">{{ t('office.delivers') }}</dt>
        <dd class="font-semibold">{{ deliveryLabel }}</dd>
      </div>
      <div>
        <dt class="text-xs font-semibold text-muted uppercase">{{ t('office.productsLabel') }}</dt>
        <dd class="tabular font-semibold">{{ summary.productCount }}</dd>
      </div>
    </dl>

    <div
      v-if="notes.requests > 0 || notes.unpriced > 0"
      class="mt-4 space-y-2 rounded-lg bg-waiting-tint px-3 py-2.5 text-sm text-waiting"
      role="note"
    >
      <p v-if="notes.requests > 0" class="flex items-start gap-2 font-semibold">
        <AppIcon name="note" :size="18" class="mt-0.5" />
        <span>{{ t('office.requestsNote') }}</span>
      </p>
      <ul v-if="requests.length > 0" class="ml-7 list-disc">
        <li v-for="request in requests" :key="request.id" class="[overflow-wrap:anywhere]">
          <span class="tabular font-bold">{{ format.quantity(request.quantity) }}</span> {{ request.text }}
        </li>
      </ul>
      <p v-if="notes.unpriced > 0" class="flex items-start gap-2 font-semibold">
        <AppIcon name="alert" :size="18" class="mt-0.5" />
        <span>{{ t('office.unpricedNote', notes.unpriced) }}</span>
      </p>
    </div>

    <div
      class="mt-5 grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 border-b border-line-strong pb-1.5 text-xs font-bold tracking-wide text-muted uppercase"
    >
      <span class="text-right">{{ t('office.lines.quantity') }}</span>
      <span class="flex justify-between gap-3">
        <span>{{ t('office.lines.product') }}</span>
        <span>{{ t('office.lines.amount') }}</span>
      </span>
    </div>
    <ul>
      <!-- The name gets the full width; unit, price and amount share the line below it. -->
      <li
        v-for="line in order.lines"
        :key="line.productId"
        class="grid grid-cols-[3rem_minmax(0,1fr)] items-baseline gap-x-3 border-b border-line py-2.5"
      >
        <span class="tabular text-right text-lg font-bold text-brand-text">{{ format.quantity(line.quantity) }}</span>
        <span class="min-w-0">
          <span class="block font-semibold [overflow-wrap:anywhere]">{{ line.name[lang] }}</span>
          <span class="flex flex-wrap items-baseline justify-between gap-x-3">
            <span class="text-sm text-muted">
              {{ line.unit[lang] }}{{ t('order.summary.separator') }}{{ line.unitPrice === null ? t('order.noPrice') : format.money(line.unitPrice) }}
            </span>
            <span class="tabular ml-auto font-semibold" :class="line.unitPrice === null ? 'text-waiting' : ''">
              {{ line.unitPrice === null ? t('order.noPrice') : format.money(lineAmount(line.unitPrice, line.quantity)) }}
            </span>
          </span>
        </span>
      </li>
    </ul>

    <p class="mt-3 flex items-baseline justify-between gap-3">
      <span class="text-sm text-muted">{{ t('order.summary.products', summary.productCount) }}</span>
      <span class="tabular text-2xl font-bold">{{ format.money(summary.total) }}</span>
    </p>
  </article>
</template>
