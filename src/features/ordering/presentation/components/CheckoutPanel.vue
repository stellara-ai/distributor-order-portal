<script setup lang="ts">
import type { Cents } from '@core/money'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import { useFormat } from '@/shared/format'
import MoreMenu from '@/shared/MoreMenu.vue'
import type { FavoriteChoice } from '../../model'
import FavoriteButton from './FavoriteButton.vue'
import SameDayNotice from './SameDayNotice.vue'
import WentOutBanner from './WentOutBanner.vue'

/**
 * Review's side on a desk (owner, 2026-12-12): a checkout's summary rather than the order again. Where it goes, the
 * day and the time; how many products and the total; the day's other order, if any, right above what can be done about
 * it; then the button, and keeping it as a favorite. The products are the list beside it, so they are not repeated.
 * With an order the office can still take them into, adding to it leads, and sending one apart follows: the reason
 * to have a second order the same day is most often a forgotten product (decided 2026-11-23). Nothing is sent or
 * added without its own click.
 */
defineProps<{
  location?: string
  day?: string
  time?: string
  products: number
  total: Cents
  unpriced: number
  ready: boolean
  label: string
  disabled: boolean
  busy: boolean
  hint?: string
  sameDay?: { reference: string; count: number; day: string; canAdd: boolean; changing: boolean }
  /** Adding to the day's order leads; the main button then sends one apart. */
  offerAdd: boolean
  favorite?: FavoriteChoice
  clearable: boolean
  wentOut?: { tone: 'warning' | 'info'; text: string }
}>()
const emit = defineEmits<{ send: []; add: []; favorite: []; clear: [] }>()
const { t } = useI18n()
const format = useFormat()

const primary =
  'raised pressable flex min-h-12 w-full items-center justify-center rounded-lg bg-brand px-6 py-1.5 text-[0.9375rem] font-medium text-on-brand text-balance hc:font-semibold active:bg-brand-press disabled:bg-well disabled:text-faint'
const secondary =
  'pressable flex min-h-12 w-full items-center justify-center rounded-lg border border-brand-text/50 bg-ground px-6 py-1.5 text-[0.9375rem] font-medium text-brand-text text-balance hover:bg-brand-tint active:bg-brand-tint disabled:opacity-60'
</script>

<template>
  <section class="ui-card rounded-[0.9375rem] p-6" :aria-label="t('order.checkout.title')">
    <div class="flex items-start gap-2">
      <h2 class="min-w-0 flex-1 text-xl leading-tight font-strong tracking-[-0.01em]">{{ t('order.checkout.title') }}</h2>
      <MoreMenu class="-mt-1.5 -mr-2" :label="t('favorites.desk.more')" :items="clearable ? [{ id: 'clear', label: t('order.clear.action'), icon: 'trash', danger: true }] : []" @choose="emit('clear')" />
    </div>
    <WentOutBanner v-if="wentOut" class="mt-3" :tone="wentOut.tone" :text="wentOut.text" />
    <!-- What the list beside cannot say: where, which day, what time; following every change there. -->
    <dl class="mt-4 space-y-2.5 text-sm">
      <div v-if="location" class="flex items-start gap-3">
        <dt class="sr-only">{{ t('order.deliveryTo') }}</dt>
        <AppIcon name="store" :size="18" class="mt-px shrink-0 text-muted" />
        <dd class="min-w-0 [overflow-wrap:anywhere]">{{ location }}</dd>
      </div>
      <div v-if="day" class="flex items-start gap-3">
        <dt class="sr-only">{{ t('order.deliveryDay') }}</dt>
        <AppIcon name="calendar-days" :size="18" class="mt-px shrink-0 text-muted" />
        <dd>{{ day }}</dd>
      </div>
      <div v-if="time" class="flex items-start gap-3">
        <dt class="sr-only">{{ t('deliveryTime.window') }}</dt>
        <AppIcon name="clock" :size="18" class="mt-px shrink-0 text-muted" />
        <dd class="tabular">{{ time }}</dd>
      </div>
    </dl>
    <div class="mt-4 border-t border-line pt-4" aria-live="polite">
      <div class="flex items-baseline justify-between gap-3">
        <span class="text-sm text-muted">{{ t('order.summary.products', products) }}</span>
        <span class="tabular text-2xl font-strong">{{ format.money(total) }}</span>
      </div>
      <p v-if="unpriced > 0" class="mt-1 text-xs text-muted">{{ t('order.summary.unpricedNote', unpriced) }}</p>
    </div>
    <SameDayNotice v-if="sameDay" class="mt-4" panel v-bind="sameDay" />
    <p v-if="hint" class="mt-3 text-sm font-semibold text-problem">{{ hint }}</p>
    <div class="mt-4 flex flex-col gap-2.5">
      <template v-if="offerAdd && sameDay">
        <button type="button" :class="primary" :disabled="!ready" @click="emit('add')">{{ t('order.change.addTo', { reference: sameDay.reference }) }}</button>
        <AsyncButton :class="secondary" :busy="busy" :disabled="disabled || !ready" :busy-label="label" @click="emit('send')">{{ label }}</AsyncButton>
      </template>
      <AsyncButton v-else :class="primary" :busy="busy" :disabled="disabled || !ready" :busy-label="label" @click="emit('send')">{{ label }}</AsyncButton>
      <FavoriteButton v-if="favorite" :state="favorite" @save="emit('favorite')" />
    </div>
  </section>
</template>
