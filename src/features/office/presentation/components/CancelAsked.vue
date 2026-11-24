<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'

/** Who in the kitchen asked to cancel the order, and when, and that its lines wait for the answer. Nothing once the office has answered. */
defineProps<{ order: OfficeOrder }>()

const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <p
    v-if="order.cancelRequest && cancelAsked(order)"
    class="mt-4 flex items-start gap-2 rounded-lg bg-problem-tint px-3 py-2.5 text-sm font-bold text-problem"
    role="note"
  >
    <AppIcon name="close" :size="18" class="mt-0.5 shrink-0" />
    <span class="min-w-0 [overflow-wrap:anywhere]">
      {{ t('office.cancel.asked', { name: order.cancelRequest.by, time: format.dateTime(order.cancelRequest.at) }) }}
      <span class="block font-normal">{{ t('office.cancel.linesWait') }}</span>
    </span>
  </p>
</template>
