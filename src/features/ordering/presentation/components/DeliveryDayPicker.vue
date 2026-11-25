<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { mayDeliverOn } from '@core/delivery'
import type { IsoDate, Weekday } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import DateSheet from '@/shared/DateSheet.vue'
import { useFormat } from '@/shared/format'

/** The next delivery days as tiles, and any later one from a calendar. */
const props = defineProps<{
  choices: IsoDate[]
  chosen: IsoDate
  today: IsoDate
  deliveryWeekdays: Weekday[]
  /** Days the office already has an order for: marked with a dot. */
  daysWithOrders: ReadonlySet<IsoDate>
  locked: boolean
}>()
const emit = defineEmits<{ choose: [day: IsoDate] }>()

const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
const later = computed(() => !props.choices.includes(props.chosen))
</script>

<template>
  <div>
    <div class="grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" :aria-label="t('order.deliveryDay')">
      <button
        v-for="day in choices"
        :key="day"
        type="button"
        role="radio"
        :aria-checked="day === chosen"
        class="pressable relative flex min-h-14 flex-col items-center justify-center rounded-lg border px-1 py-1.5 disabled:opacity-60"
        :class="day === chosen ? 'border-brand bg-brand text-on-brand' : 'border-key-edge bg-key text-ink active:bg-tap'"
        :disabled="locked"
        @click="emit('choose', day)"
      >
        <span class="text-sm font-semibold">{{ format.weekday(day) }}</span>
        <span class="tabular text-base font-bold">{{ format.dayOfMonth(day) }}</span>
        <!-- A dot marks a day the office already has an order for; choosing it explains below. -->
        <template v-if="daysWithOrders.has(day)">
          <span class="absolute top-1.5 right-1.5 size-2 rounded-full bg-current" aria-hidden="true" />
          <span class="sr-only">{{ t('order.sameDay.tile') }}</span>
        </template>
      </button>
    </div>
    <button
      type="button"
      aria-haspopup="dialog"
      class="pressable mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border px-3 py-1.5 text-base leading-tight font-semibold disabled:opacity-60"
      :class="later ? 'border-brand bg-brand text-on-brand' : 'border-key-edge bg-key text-ink active:bg-tap'"
      :disabled="locked"
      @click="sheet?.open()"
    >
      <AppIcon name="calendar" :size="20" />
      <span>{{ later ? t('order.otherDate.chosen', { day: format.day(chosen) }) : t('order.otherDate.choose') }}</span>
    </button>
    <DateSheet
      ref="sheet"
      :chosen="chosen"
      :today="today"
      :allowed="(day) => mayDeliverOn(day, today, deliveryWeekdays)"
      :days-with-orders="daysWithOrders"
      @choose="emit('choose', $event)"
    />
  </div>
</template>
