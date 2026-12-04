<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { canMoveDelivery } from '@core/deliveryMove'
import type { IsoDate } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import type { OfficeOrder } from '../../model'
import type { DayMove } from './dayMove'
import MoveDaySheet from './MoveDaySheet.vue'

/**
 * When the order goes, on one line as on the client's screen, red when late. Where the person
 * may move it, the line itself opens the days, with a pencil: the day is changed where it is read.
 */
const props = defineProps<{
  order: OfficeOrder
  deliveryLabel: string
  late: boolean
  today: IsoDate | undefined
  dayMove: DayMove
}>()
const emit = defineEmits<{ move: [day: IsoDate] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const movable = computed(() => props.today !== undefined && props.dayMove.allowed && canMoveDelivery(props.order))
const saving = computed(() => props.dayMove.saving === props.order.reference)
</script>

<template>
  <div class="mt-4 text-base max-sm:mt-2">
    <AsyncButton
      v-if="movable && today"
      aria-haspopup="dialog"
      class="pressable -mx-2 inline-flex min-h-11 max-w-[calc(100%+1rem)] items-center rounded-lg px-2 text-left active:bg-tap disabled:opacity-60"
      :busy="saving"
      :disabled="dayMove.disabled"
      :busy-label="t('office.edit.saving')"
      @click="sheet?.open()"
    >
      <span class="min-w-0">
        <span class="text-muted">{{ t('order.timeline.delivery') }}</span>{{ ' ' }}<span class="font-semibold" :class="late ? 'text-problem' : ''">{{ deliveryLabel }}<template v-if="order.deliveryTime">{{ t('order.summary.separator') }}<DeliveryTimeText :time="order.deliveryTime" /></template></span>
        <span class="sr-only">{{ t('order.summary.separator') }}{{ t('office.day.change') }}</span>
      </span>
      <AppIcon name="edit" :size="18" class="ml-1.5 shrink-0 text-brand-text" />
    </AsyncButton>
    <p v-else>
      <span class="text-muted">{{ t('order.timeline.delivery') }}</span>{{ ' ' }}<span class="font-semibold" :class="late ? 'text-problem' : ''">{{ deliveryLabel }}<template v-if="order.deliveryTime">{{ t('order.summary.separator') }}<DeliveryTimeText :time="order.deliveryTime" /></template></span>
    </p>
    <MoveDaySheet v-if="movable && today" ref="sheet" :order="order" :today="today" :delivery-weekdays="dayMove.deliveryWeekdays" @move="emit('move', $event)" />
    <p v-if="dayMove.failed === order.reference" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ dayMove.notAllowed ? t('common.notAllowed') : t('office.day.failed') }}</p>
  </div>
</template>
