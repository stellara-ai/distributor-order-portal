<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { LineChange } from '@core/orderChanges'

import AppIcon from './AppIcon.vue'
import { removalReasonLabel } from './removalReason'

/** What the office did to a line: changed it, or removed it and why. A screen reader hears it in full. */
const props = defineProps<{ change: LineChange }>()

const { t } = useI18n()

const reason = computed(() => props.change.reason)
const label = computed(() => {
  if (!reason.value) return t('order.changes.flag.office')
  // Asked for by the client, or no reason that helps: the cross already says it was removed.
  if (reason.value === 'chefAsked') return t('order.changes.flag.client')
  if (reason.value === 'other') return t('order.changes.flag.removed')
  return removalReasonLabel(t, reason.value)
})
const spoken = computed(() =>
  reason.value ? t('order.changes.removed', { reason: removalReasonLabel(t, reason.value) }) : t('order.changes.changed'),
)
</script>

<template>
  <span
    class="relative inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap"
    :class="reason ? 'bg-problem-tint text-problem' : 'bg-by-office-tint text-by-office'"
  >
    <AppIcon :name="reason ? 'close' : 'edit'" :size="14" class="shrink-0" />
    <span aria-hidden="true">{{ label }}</span>
    <span class="sr-only">{{ spoken }}</span>
  </span>
</template>
