<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'

import { useFormat } from '@/shared/format'
import type { PastOrder } from '../../model'

/** Where a request to cancel an order stands: asked, kept by the office, or nothing to say. A canceled order's status says the rest. */
defineProps<{ order: PastOrder }>()

const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <span v-if="order.cancelRequest && order.status !== 'canceled'" class="block text-sm font-semibold text-waiting">
    {{
      cancelAsked(order)
        ? t('order.cancel.asked', { time: format.dateTime(order.cancelRequest.at), name: order.cancelRequest.by })
        : t('order.cancel.kept')
    }}
  </span>
</template>
