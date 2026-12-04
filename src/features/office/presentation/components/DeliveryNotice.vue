<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { howToReach } from '@core/contacts'
import { canMoveDelivery } from '@core/deliveryMove'
import type { IsoDate } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import type { DayMove } from './dayMove'
import { isLate } from './inbox'
import MoveDaySheet from './MoveDaySheet.vue'

/**
 * On a late order, what to settle before it is invoiced: was it delivered, or does it
 * move to another day? It offers the new day and the call to the kitchen. Once moved,
 * it keeps the day the chef asked for; the delivery line under it changes the day again
 * until the order is invoiced. Nothing on any other order.
 */
const props = withDefaults(
  defineProps<{
    order: OfficeOrder
    today: IsoDate | undefined
    dayMove: DayMove
    /** Its buttons (new day, call) are here while late; on a phone the call is in the bottom toolbar and the day on the delivery line, and this only says why. */
    tools?: boolean
  }>(),
  { tools: true },
)
const emit = defineEmits<{ move: [day: IsoDate]; call: [] }>()

const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')

const late = computed(() => isLate(props.order, props.today) && canMoveDelivery(props.order))
const reach = computed(() => howToReach(props.order.placedBy, props.order.location))
const saving = computed(() => props.dayMove.saving === props.order.reference)
</script>

<template>
  <section
    v-if="late || order.moved"
    class="mt-4 rounded-lg py-2.5 text-sm"
    :class="late ? 'text-problem hc:bg-problem-tint hc:px-3' : 'bg-well px-3'"
    role="note"
  >
    <p class="flex items-start gap-2 font-bold">
      <AppIcon :name="late ? 'clock' : 'calendar'" :size="18" class="mt-0.5 shrink-0" />
      <span class="min-w-0">
        <span v-if="order.moved" class="block">{{ t('office.day.moved', { day: format.day(order.moved.from) }) }}</span>
        <span v-if="late" class="block">{{ t('office.day.late', { day: format.day(order.deliveryDate) }) }}</span>
      </span>
    </p>
    <div v-if="tools && late && today" class="mt-2.5 flex flex-wrap gap-2">
      <AsyncButton
        v-if="dayMove.allowed"
        data-look
        aria-haspopup="dialog"
        class="raised pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-base font-normal hc:font-semibold whitespace-nowrap disabled:opacity-60 border-brand bg-brand text-on-brand active:bg-brand-press"
        :busy="saving"
        :disabled="dayMove.disabled"
        :busy-label="t('office.edit.saving')"
        @click="sheet?.open()"
      >
        <AppIcon name="calendar" :size="20" />
        <span>{{ t('office.day.change') }}</span>
      </AsyncButton>
      <button
        v-if="reach.phone || reach.email"
        type="button"
        class="raised pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 text-base font-normal hc:font-semibold whitespace-nowrap text-ink active:bg-tap"
        @click="emit('call')"
      >
        <AppIcon :name="reach.phone ? 'phone' : 'mail'" :size="20" />
        <span>{{ reach.phone ? t('office.contact.call') : t('office.contact.email') }}</span>
      </button>
      <MoveDaySheet ref="sheet" :order="order" :today="today" :delivery-weekdays="dayMove.deliveryWeekdays" @move="emit('move', $event)" />
    </div>
  </section>
</template>
