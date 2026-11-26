<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink } from 'vue-router'

import type { DeliveryTime } from '@core/delivery'
import AppIcon from '@/shared/AppIcon.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'

/** One stop of the day, as a big card that opens it: its number, where, when, and how it stands. */
defineProps<{
  to: RouteLocationRaw
  number: number
  name: string
  clientName: string
  street?: string
  time?: DeliveryTime
  products: number
  /** `waiting`: no invoice yet. */
  state: 'todo' | 'waiting' | 'delivered'
  /** The first stop still to deliver. */
  next?: boolean
  /** When it was delivered, already written. */
  deliveredAt?: string
}>()
const { t } = useI18n()
</script>

<template>
  <RouterLink
    :to="to"
    class="pressable flex items-start gap-3 rounded-lg border p-4 active:bg-tap"
    :class="next ? 'border-brand bg-brand-tint' : state === 'delivered' ? 'border-line bg-well' : 'border-line bg-chosen'"
  >
    <span
      class="tabular flex size-11 shrink-0 items-center justify-center rounded-full text-xl font-bold"
      :class="state === 'delivered' ? 'bg-ok-tint text-ok' : next ? 'bg-brand text-on-brand' : 'bg-key text-ink'"
      aria-hidden="true"
    >
      <AppIcon v-if="state === 'delivered'" name="check" :size="24" />
      <template v-else>{{ number }}</template>
    </span>
    <span class="min-w-0 flex-1">
      <span v-if="next" class="block text-sm font-bold text-brand-text uppercase">{{ t('drive.stops.next') }}</span>
      <span class="block text-xl leading-snug font-bold [overflow-wrap:anywhere]" :class="state === 'delivered' ? 'text-muted' : ''">{{ name }}</span>
      <span class="block text-muted [overflow-wrap:anywhere]">{{ clientName }}</span>
      <span v-if="street" class="block [overflow-wrap:anywhere]">{{ street }}</span>
      <span class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span v-if="time" class="font-semibold"><DeliveryTimeText :time="time" /></span>
        <span class="text-muted">{{ t('drive.stops.products', products) }}</span>
      </span>
      <span v-if="state === 'delivered'" class="mt-1 block font-semibold text-ok">{{ t('drive.stops.delivered', { time: deliveredAt ?? '' }) }}</span>
      <span v-else-if="state === 'waiting'" class="mt-1 inline-flex items-center gap-1 rounded-md bg-waiting-tint px-2 py-0.5 font-semibold text-waiting">
        <AppIcon name="clock" :size="16" />{{ t('drive.stops.noInvoice') }}
      </span>
    </span>
    <AppIcon name="chevron-right" class="mt-3 text-muted" />
  </RouterLink>
</template>
