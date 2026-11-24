<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import type { OrderFlag } from './inbox'

/** What an order is, in a word or two each: the same flags, in the same colours, in the table, the phone's list and the open order. */
defineProps<{ flags: OrderFlag[] }>()

const { t } = useI18n()

function label(flag: OrderFlag): string {
  if (flag === 'sent') return t('office.status.sent')
  if (flag === 'confirmed') return t('office.status.confirmed')
  if (flag === 'delivered') return t('office.status.delivered')
  if (flag === 'canceled') return t('office.status.canceled')
  if (flag === 'cancelAsked') return t('office.flags.cancelAsked')
  if (flag === 'late') return t('office.flags.late')
  if (flag === 'unpriced') return t('office.flags.unpriced')
  if (flag === 'request') return t('office.flags.request')
  if (flag === 'note') return t('office.flags.note')
  if (flag === 'clientChanged') return t('office.flags.clientChanged')
  return t('office.flags.officeChanged')
}

/** Who changed it is one word beside the pencil; a screen reader hears the rest. */
function spoken(flag: OrderFlag): string | undefined {
  if (flag === 'cancelAsked') return t('office.flags.cancelAskedFull')
  if (flag === 'clientChanged') return t('office.flags.clientChangedFull')
  return flag === 'officeChanged' ? t('office.flags.officeChangedFull') : undefined
}

const style: Record<OrderFlag, string> = {
  sent: 'bg-new-tint text-new',
  confirmed: 'bg-ok-tint text-ok',
  delivered: 'bg-well text-ink',
  canceled: 'bg-well text-muted',
  cancelAsked: 'bg-problem text-ground',
  late: 'bg-problem-tint text-problem',
  unpriced: 'bg-waiting-tint text-waiting',
  request: 'bg-waiting-tint text-waiting',
  note: 'bg-tap text-ink',
  clientChanged: 'bg-by-client-tint text-by-client',
  officeChanged: 'bg-by-office-tint text-by-office',
}

const icons: Record<OrderFlag, IconName> = {
  sent: 'inbox',
  confirmed: 'check',
  delivered: 'truck',
  canceled: 'close',
  cancelAsked: 'close',
  late: 'clock',
  unpriced: 'tag',
  request: 'chat',
  note: 'note',
  clientChanged: 'edit',
  officeChanged: 'edit',
}
</script>

<template>
  <span class="flex flex-wrap gap-1">
    <span
      v-for="flag in flags"
      :key="flag"
      class="relative inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap"
      :class="style[flag]"
    >
      <AppIcon :name="icons[flag]" :size="14" class="shrink-0" />
      <span :aria-hidden="spoken(flag) ? true : undefined">{{ label(flag) }}</span>
      <span v-if="spoken(flag)" class="sr-only">{{ spoken(flag) }}</span>
    </span>
  </span>
</template>
