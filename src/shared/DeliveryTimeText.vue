<script setup lang="ts">
import { computed } from 'vue'

import type { DeliveryTime } from '@core/delivery'

import { useDeliveryTime } from './deliveryTime'
import { hoursText } from './hours'

/** A delivery time in full. Where it needs two lines, the hours go to the second together. */
const props = defineProps<{ time: DeliveryTime }>()

const { periodLabel, fullText } = useDeliveryTime()

const period = computed(() =>
  props.time.kind === 'period' ? { label: periodLabel(props.time.period), hours: hoursText(props.time) } : undefined,
)
</script>

<template>
  <i18n-t v-if="period" keypath="deliveryTime.withHours" tag="span" scope="global">
    <template #period>{{ period.label }}</template>
    <template #hours><span class="inline-block">{{ period.hours }}</span></template>
  </i18n-t>
  <span v-else class="inline-block">{{ fullText(time) }}</span>
</template>
