<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import type { OrderFlag } from './inbox'

/** What an order is, in a word or two each: the same flags, in the same colours, in the table, the phone's list and the open order. */
defineProps<{
  flags: OrderFlag[]
  /** In a table with little room, who changed it stands for "Changed by…": the pencil says the rest, and a screen reader hears it in full. */
  compact?: boolean
}>()

const { t } = useI18n()

function label(flag: OrderFlag): string {
  if (flag === 'sent') return t('office.status.sent')
  if (flag === 'confirmed') return t('office.status.confirmed')
  if (flag === 'delivered') return t('office.status.delivered')
  if (flag === 'late') return t('office.flags.late')
  if (flag === 'unpriced') return t('office.flags.unpriced')
  if (flag === 'request') return t('office.flags.request')
  if (flag === 'note') return t('office.flags.note')
  if (flag === 'clientChanged') return t('office.flags.clientChanged')
  return t('office.flags.officeChanged')
}

function shortLabel(flag: OrderFlag): string | undefined {
  if (flag === 'clientChanged') return t('office.flags.client')
  return flag === 'officeChanged' ? t('office.flags.office') : undefined
}

const style: Record<OrderFlag, string> = {
  sent: 'bg-new-tint text-new',
  confirmed: 'bg-ok-tint text-ok',
  delivered: 'bg-well text-ink',
  late: 'bg-problem-tint text-problem',
  unpriced: 'bg-waiting-tint text-waiting',
  request: 'bg-waiting-tint text-waiting',
  note: 'bg-tap text-ink',
  clientChanged: 'bg-by-client-tint text-by-client',
  officeChanged: 'bg-by-office-tint text-by-office',
}

const icons: Partial<Record<OrderFlag, IconName>> = { note: 'note', clientChanged: 'edit', officeChanged: 'edit' }
</script>

<template>
  <span class="flex flex-wrap gap-1">
    <span
      v-for="flag in flags"
      :key="flag"
      class="relative inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap"
      :class="style[flag]"
    >
      <AppIcon v-if="icons[flag]" :name="icons[flag]" :size="14" class="shrink-0" />
      <span :class="compact && shortLabel(flag) ? 'max-wide:sr-only' : ''">{{ label(flag) }}</span>
      <span v-if="compact && shortLabel(flag)" class="wide:hidden" aria-hidden="true">{{ shortLabel(flag) }}</span>
    </span>
  </span>
</template>
