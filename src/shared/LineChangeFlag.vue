<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { AddedByOffice, LineChange } from '@core/orderChanges'

import AppIcon, { type IconName } from './AppIcon.vue'
import { removalReasonLabel } from './removalReason'

/** What the office did to a line: changed it, removed it and why, or added it, perhaps instead of another. A screen reader hears it in full. */
const props = defineProps<{
  change?: LineChange
  added?: AddedByOffice
  /** The name of the product an added one is sent instead of. */
  instead?: string
}>()

const { t } = useI18n()

const flag = computed<{ icon: IconName; label: string; spoken: string; removed: boolean }>(() => {
  if (props.added) {
    const label = props.added.substitutes ? t('order.changes.flag.substitute') : t('order.changes.flag.added')
    return { icon: props.added.substitutes ? 'repeat' : 'plus', label, spoken: t('order.changes.added'), removed: false }
  }
  const reason = props.change?.reason
  if (!reason) return { icon: 'edit', label: t('order.changes.flag.office'), spoken: t('order.changes.changed'), removed: false }
  const why = removalReasonLabel(t, reason)
  // Asked for by the client, or no reason that helps: the cross already says it was removed.
  const label = reason === 'chefAsked' ? t('order.changes.flag.client') : reason === 'other' ? t('order.changes.flag.removed') : why
  return { icon: 'close', label, spoken: t('order.changes.removed', { reason: why }), removed: true }
})
</script>

<template>
  <span class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
    <span
      class="relative inline-flex items-center gap-1 rounded-full py-0.5 text-xs font-semibold hc:px-2 whitespace-nowrap"
      :class="flag.removed ? 'text-problem hc:bg-problem-tint' : 'text-by-office hc:bg-by-office-tint'"
    >
      <AppIcon :name="flag.icon" :size="14" class="shrink-0" />
      <span aria-hidden="true">{{ flag.label }}</span>
      <span class="sr-only">{{ flag.spoken }}</span>
    </span>
    <span v-if="instead" class="min-w-0 text-sm text-muted [overflow-wrap:anywhere]">{{ t('order.changes.insteadOf', { product: instead }) }}</span>
  </span>
</template>
