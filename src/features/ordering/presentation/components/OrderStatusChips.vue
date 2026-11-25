<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import type { OrderStatus } from '../../model'

/** Where an order stands, as the chef reads it, in the colours the office sees (`OfficeStatusChip`). A delivered order is invoiced too, and says both. */
const props = defineProps<{ status: OrderStatus }>()

const { t } = useI18n()

const style: Record<OrderStatus, string> = {
  sent: 'bg-new-tint text-new',
  confirmed: 'bg-ok-tint text-ok',
  delivered: 'bg-well text-ink',
  canceled: 'bg-well text-muted',
}
const icons: Record<OrderStatus, IconName> = { sent: 'send', confirmed: 'check', delivered: 'truck', canceled: 'close' }

const statuses = computed<OrderStatus[]>(() => (props.status === 'delivered' ? ['confirmed', 'delivered'] : [props.status]))

function label(status: OrderStatus): string {
  if (status === 'sent') return t('order.status.sent')
  if (status === 'confirmed') return t('order.status.confirmed')
  return status === 'delivered' ? t('order.status.delivered') : t('order.status.canceled')
}
</script>

<template>
  <span class="flex flex-wrap justify-end gap-1.5">
    <span
      v-for="item in statuses"
      :key="item"
      class="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm whitespace-nowrap hc:font-semibold"
      :class="style[item]"
    >
      <AppIcon :name="icons[item]" :size="16" />
      <span>{{ label(item) }}</span>
    </span>
  </span>
</template>
