<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink } from 'vue-router'

import type { DeliveryTime } from '@core/delivery'
import AppIcon from '@/shared/AppIcon.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'

/** One stop of the day, a place, as a big card that opens it: its number, where, when, how many orders, and how it stands. */
defineProps<{
  to: RouteLocationRaw
  number: number
  name: string
  clientName: string
  street?: string
  time?: DeliveryTime
  products: number
  orders: number
  /** Its orders still without an invoice. */
  noInvoice: number
  delivered: boolean
  /** The first stop still to deliver: its number circle is filled and it says so. The tinted fill is only for the place last opened. */
  next?: boolean
  /** The place last opened: back on the list it shows chosen, as in every list. */
  chosen?: boolean
  /** When it was delivered, already written. */
  deliveredAt?: string
  /** On no route: every driver sees it until the office places it. */
  unrouted?: boolean
}>()
const { t } = useI18n()
</script>

<template>
  <RouterLink
    :to="to"
    class="pressable flex items-start gap-3 rounded-lg border p-4 active:bg-tap"
    :class="chosen ? 'ui-chosen-card border-line' : delivered ? 'border-line bg-well' : 'border-line bg-chosen'"
  >
    <span
      class="tabular flex size-11 shrink-0 items-center justify-center rounded-full text-xl font-bold"
      :class="delivered ? 'bg-ok-tint text-ok' : next ? 'bg-brand text-on-brand' : 'bg-key text-ink'"
      aria-hidden="true"
    >
      <AppIcon v-if="delivered" name="check" :size="24" />
      <template v-else>{{ number }}</template>
    </span>
    <span class="min-w-0 flex-1">
      <span v-if="next" class="block text-sm font-bold text-brand-text uppercase">{{ t('drive.stops.next') }}</span>
      <span class="block text-xl leading-snug font-bold [overflow-wrap:anywhere]" :class="delivered ? 'text-muted' : ''">{{ name }}</span>
      <span class="block text-muted [overflow-wrap:anywhere]">{{ clientName }}</span>
      <span v-if="unrouted" class="mt-0.5 inline-block rounded-md bg-key px-2 py-0.5 text-sm font-semibold text-muted">{{ t('drive.stops.unrouted') }}</span>
      <span v-if="street" class="block [overflow-wrap:anywhere]">{{ street }}</span>
      <span class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span v-if="time" class="font-semibold"><DeliveryTimeText :time="time" /></span>
        <span class="text-muted">{{ t('drive.stops.products', products) }}</span>
        <span v-if="orders > 1" class="font-semibold">{{ t('drive.stops.orders', orders) }}</span>
      </span>
      <span v-if="delivered" class="mt-1 block font-semibold text-ok">{{ t('drive.stops.delivered', { time: deliveredAt ?? '' }) }}</span>
      <span v-else-if="noInvoice > 0" class="mt-1 inline-flex items-center gap-1 rounded-md bg-waiting-tint px-2 py-0.5 font-semibold text-waiting">
        <AppIcon name="clock" :size="16" />{{ noInvoice === orders ? t('drive.stops.noInvoice') : t('drive.stops.someNoInvoice', noInvoice) }}
      </span>
    </span>
    <AppIcon name="chevron-right" class="mt-3 text-muted" />
  </RouterLink>
</template>
