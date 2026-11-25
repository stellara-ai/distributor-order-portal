<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type OrderStatus, orderStatuses } from '@core/orderStatus'

import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import type { OrderFlag } from './inbox'

/**
 * What an order is, in a word or two each, the same in the table, the phone's list and
 * the open order. Where it stands is plain text, with when it got there under it (the
 * slot). What asks the office to act has a colour, and so does an order that was changed, in the colour of a changed line.
 */
const props = defineProps<{ flags: OrderFlag[] }>()

const { t } = useI18n()

type Mark = Exclude<OrderFlag, OrderStatus>
const isStatus = (flag: OrderFlag): flag is OrderStatus => (orderStatuses as readonly string[]).includes(flag)

// A delivered order is invoiced too, and says both.
const standing = computed(() => props.flags.filter(isStatus).map(statusLabel).join(t('order.summary.separator')))
const marks = computed(() => props.flags.filter((flag): flag is Mark => !isStatus(flag)))

function statusLabel(status: OrderStatus): string {
  if (status === 'sent') return t('office.status.sent')
  if (status === 'confirmed') return t('office.status.confirmed')
  return status === 'delivered' ? t('office.status.delivered') : t('office.status.canceled')
}

function label(flag: Mark): string {
  if (flag === 'cancelAsked') return t('office.flags.cancelAsked')
  if (flag === 'late') return t('office.flags.late')
  if (flag === 'unpriced') return t('office.flags.unpriced')
  if (flag === 'request') return t('office.flags.request')
  return flag === 'note' ? t('office.flags.note') : t('office.flags.changed')
}

const style: Record<Mark, string> = {
  cancelAsked: 'bg-problem px-2 text-ground',
  late: 'text-problem hc:bg-problem-tint',
  unpriced: 'text-waiting hc:bg-waiting-tint',
  request: 'text-waiting hc:bg-waiting-tint',
  note: 'text-muted hc:bg-well',
  changed: 'text-by-office hc:bg-by-office-tint',
}

const icons: Record<Mark, IconName> = {
  cancelAsked: 'close',
  late: 'clock',
  unpriced: 'tag',
  request: 'chat',
  note: 'note',
  changed: 'edit',
}
</script>

<template>
  <span class="flex flex-wrap items-center gap-x-3 gap-y-1 hc:gap-x-1.5">
    <span v-if="standing" class="text-xs text-muted">
      <span class="font-semibold">{{ standing }}</span>
      <slot />
    </span>
    <span
      v-for="flag in marks"
      :key="flag"
      class="relative inline-flex items-center gap-1 rounded-full py-0.5 text-xs font-semibold whitespace-nowrap hc:px-2"
      :class="style[flag]"
    >
      <AppIcon :name="icons[flag]" :size="14" class="shrink-0" />
      <!-- "Cancel" in a row is a request, not a button; a screen reader hears it in full. -->
      <span :aria-hidden="flag === 'cancelAsked' ? true : undefined">{{ label(flag) }}</span>
      <span v-if="flag === 'cancelAsked'" class="sr-only">{{ t('office.flags.cancelAskedFull') }}</span>
    </span>
  </span>
</template>
