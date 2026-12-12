<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type OrderStatus, orderStatuses } from '@core/orderStatus'

import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import type { OrderFlag } from './inbox'

/**
 * What an order is, in a word or two each, the same in the table, the phone's list and
 * the open order. Where it stands is plain text, with when it got there under it (the
 * slot). The rest are words on a soft fill: in color where the office has to act, and where an order was changed, in the color of a changed line.
 * Once settled (delivered and paid), a voided invoice and a credit read as history, in grey.
 */
const props = defineProps<{
  flags: OrderFlag[]
  /** A note shows as its icon alone, named for a screen reader and on hover. */
  noteIcon?: boolean
  /** Delivered and owing nothing. */
  settled?: boolean
}>()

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
  if (flag === 'needsLook') return t('office.flags.needsLook')
  if (flag === 'unpriced') return t('office.flags.unpriced')
  if (flag === 'request') return t('office.flags.request')
  if (flag === 'invoiceVoided') return t('office.flags.invoiceVoided')
  if (flag === 'credited') return t('office.flags.credited')
  if (flag === 'overdue') return t('office.flags.overdue')
  return flag === 'note' ? t('office.flags.note') : t('office.flags.changed')
}

const style: Record<Mark, string> = {
  cancelAsked: 'bg-problem text-ground',
  late: 'bg-problem-tint text-problem',
  needsLook: 'bg-waiting-tint text-waiting',
  unpriced: 'bg-waiting-tint text-waiting',
  request: 'bg-waiting-tint text-waiting',
  note: 'bg-key text-muted hc:bg-well',
  changed: 'bg-by-office-tint text-by-office',
  invoiceVoided: 'bg-problem-tint text-problem',
  credited: 'bg-by-office-tint text-by-office',
  overdue: 'bg-problem-tint text-problem',
}
/** History once the order is settled. */
const past: ReadonlySet<Mark> = new Set(['invoiceVoided', 'credited'])
const styleOf = (flag: Mark) => (props.settled && past.has(flag) ? 'bg-key text-muted hc:bg-well' : style[flag])

const icons: Record<Mark, IconName> = {
  cancelAsked: 'close',
  late: 'clock',
  needsLook: 'eye',
  unpriced: 'tag',
  request: 'chat',
  note: 'note',
  changed: 'edit',
  invoiceVoided: 'close',
  credited: 'receipt-refund',
  overdue: 'cash',
}
</script>

<template>
  <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
    <!-- Where it stands is quiet: a small grey dot and its words. What needs the office stands out beside it. -->
    <span v-if="standing" class="text-[0.8125rem] text-muted">
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap hc:font-semibold"><span class="size-1.5 shrink-0 rounded-full bg-current opacity-60" aria-hidden="true" />{{ standing }}</span>
      <slot />
    </span>
    <span
      v-for="flag in marks"
      :key="flag"
      class="relative inline-flex items-center gap-1 rounded-md py-0.5 text-xs font-medium whitespace-nowrap hc:font-semibold"
      :class="[styleOf(flag), noteIcon && flag === 'note' ? 'px-1' : 'px-1.5']"
      :title="noteIcon && flag === 'note' ? label(flag) : undefined"
    >
      <AppIcon :name="icons[flag]" :size="13" class="shrink-0" />
      <!-- "Cancel" in a row is a request, not a button; a screen reader hears it in full. -->
      <span :class="noteIcon && flag === 'note' ? 'sr-only' : ''" :aria-hidden="flag === 'cancelAsked' ? true : undefined">{{ label(flag) }}</span>
      <span v-if="flag === 'cancelAsked'" class="sr-only">{{ t('office.flags.cancelAskedFull') }}</span>
    </span>
  </span>
</template>
