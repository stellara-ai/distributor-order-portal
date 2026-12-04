<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { howToReach } from '@core/contacts'
import { canMoveDelivery, mayMoveTo } from '@core/deliveryMove'
import type { IsoDate } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import DateSheet from '@/shared/DateSheet.vue'
import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import type { DayMove } from './dayMove'
import { isLate } from './inbox'

/**
 * On a late order, what to settle before it is invoiced: was it delivered, or does it
 * move to another day? It offers the new day and the call to the kitchen. Once moved,
 * it keeps the day the chef asked for, and the day can be changed again until the
 * order is invoiced. Nothing on any other order.
 */
const props = withDefaults(
  defineProps<{
    order: OfficeOrder
    today: IsoDate | undefined
    dayMove: DayMove
    /** Its buttons (new day, call) are here; on a phone they are in the bottom toolbar, and this only says why. */
    tools?: boolean
  }>(),
  { tools: true },
)
const emit = defineEmits<{ move: [day: IsoDate]; call: [] }>()

const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')

const late = computed(() => isLate(props.order, props.today) && canMoveDelivery(props.order))
const movable = computed(() => props.today !== undefined && canMoveDelivery(props.order))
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
    <div v-if="tools && movable && today" class="mt-2.5 flex flex-wrap gap-2">
      <AsyncButton
        v-if="dayMove.allowed"
        :data-look="late ? '' : undefined"
        aria-haspopup="dialog"
        class="raised pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-base font-normal hc:font-semibold whitespace-nowrap disabled:opacity-60"
        :class="late ? 'border-brand bg-brand text-on-brand active:bg-brand-press' : 'border-key-edge bg-chosen text-ink active:bg-tap'"
        :busy="saving"
        :disabled="dayMove.disabled"
        :busy-label="t('office.edit.saving')"
        @click="sheet?.open()"
      >
        <AppIcon name="calendar" :size="20" />
        <span>{{ t('office.day.change') }}</span>
      </AsyncButton>
      <button
        v-if="late && (reach.phone || reach.email)"
        type="button"
        class="raised pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 text-base font-normal hc:font-semibold whitespace-nowrap text-ink active:bg-tap"
        @click="emit('call')"
      >
        <AppIcon :name="reach.phone ? 'phone' : 'mail'" :size="20" />
        <span>{{ reach.phone ? t('office.contact.call') : t('office.contact.email') }}</span>
      </button>
      <DateSheet
        ref="sheet"
        :chosen="order.deliveryDate"
        :today="today"
        :allowed="(day) => mayMoveTo(day, today ?? day, dayMove.deliveryWeekdays)"
        @choose="emit('move', $event)"
      />
    </div>
    <p v-if="dayMove.failed === order.reference" class="mt-2 font-semibold text-problem" role="alert">{{ dayMove.notAllowed ? t('common.notAllowed') : t('office.day.failed') }}</p>
  </section>
</template>
