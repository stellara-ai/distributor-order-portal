<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { OrderStatus } from '@core/orderStatus'

import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'

/** New is blue; Invoiced is green; Delivered is plain. The last two say when, under them. */
const props = defineProps<{
  status: OrderStatus
  confirmedAt?: string
  deliveredAt?: string
}>()
const { t } = useI18n()
const format = useFormat()

const label = computed(() => {
  if (props.status === 'sent') return t('office.status.sent')
  if (props.status === 'confirmed') return t('office.status.confirmed')
  return props.status === 'delivered' ? t('office.status.delivered') : t('office.status.canceled')
})

const since = computed(() => {
  if (props.status === 'confirmed') return props.confirmedAt
  return props.status === 'delivered' ? props.deliveredAt : undefined
})

const icons: Record<OrderStatus, IconName> = { sent: 'inbox', confirmed: 'check', delivered: 'truck', canceled: 'close' }
const style: Record<OrderStatus, string> = {
  sent: 'bg-new-tint text-new',
  confirmed: 'bg-ok-tint text-ok',
  delivered: 'bg-well text-ink',
  canceled: 'bg-well text-muted',
}
</script>

<template>
  <span class="inline-flex flex-col items-center gap-0.5">
    <span class="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap" :class="style[status]">
      <AppIcon :name="icons[status]" :size="14" class="shrink-0" />
      <span>{{ label }}</span>
    </span>
    <span v-if="since" class="tabular text-xs whitespace-nowrap text-muted">{{ format.dateTime(since) }}</span>
  </span>
</template>
