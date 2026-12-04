<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { mayMoveTo } from '@core/deliveryMove'
import type { IsoDate, Weekday } from '@core/ordering'

import DateSheet from '@/shared/DateSheet.vue'
import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'

/**
 * Moving an order to another delivery day. The customer and the driver are told at once, so
 * a tap only picks the day and the button names the move ("Move to Tue Dec 8"). It says
 * what is set now, and the day the customer asked for once the office has moved it.
 */
const props = defineProps<{
  order: OfficeOrder
  today: IsoDate
  deliveryWeekdays: readonly Weekday[]
}>()
const emit = defineEmits<{ move: [day: IsoDate] }>()

const { t } = useI18n()
const format = useFormat()
const { shortText } = useDeliveryTime()
const sheet = useTemplateRef('sheet')

const lead = computed(() => {
  const { deliveryDate, deliveryTime, moved } = props.order
  const day = deliveryTime ? `${format.day(deliveryDate)}${t('order.summary.separator')}${shortText(deliveryTime)}` : format.day(deliveryDate)
  const now = t('office.day.now', { day })
  return moved ? `${now}${t('order.summary.separator')}${t('office.day.asked', { day: format.day(moved.from) })}` : now
})

defineExpose({ open: () => sheet.value?.open() })
</script>

<template>
  <DateSheet
    ref="sheet"
    :chosen="order.deliveryDate"
    :today="today"
    :asked="order.moved?.from"
    :lead="lead"
    :commit="(day: IsoDate) => t('office.day.moveTo', { day: format.day(day) })"
    :allowed="(day: IsoDate) => mayMoveTo(day, today, deliveryWeekdays)"
    @choose="emit('move', $event)"
  />
</template>
