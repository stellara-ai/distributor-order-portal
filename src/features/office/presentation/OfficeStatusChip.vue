<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { OrderStatus } from '@core/orderStatus'

/** New waits in amber; Confirmed is green; Delivered is plain. */
const props = defineProps<{ status: OrderStatus }>()
const { t } = useI18n()

const label = computed(() => {
  if (props.status === 'sent') return t('office.status.sent')
  if (props.status === 'confirmed') return t('office.status.confirmed')
  return t('office.status.delivered')
})

const style: Record<OrderStatus, string> = {
  sent: 'bg-waiting-tint text-waiting',
  confirmed: 'bg-ok-tint text-ok',
  delivered: 'bg-well text-ink',
}
</script>

<template>
  <span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap" :class="style[status]">
    {{ label }}
  </span>
</template>
