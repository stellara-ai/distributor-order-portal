<script setup lang="ts">
import { computed } from 'vue'

import type { IsoDate } from '@core/ordering'

import { monthWeeks } from './calendar'

/**
 * One month's days, a week to a row, for the date sheet to turn through. How each day looks and
 * is read aloud comes from the sheet, which holds what is chosen; a tap hands the day back.
 */
const props = defineProps<{
  /** "2026-12". */
  month: string
  today: IsoDate
  /** The one day Tab stops on. */
  current: IsoDate
  /** Shown as chosen (pressed). */
  marked: IsoDate
  allowed: (day: IsoDate) => boolean
  look: (day: IsoDate) => string
  label: (day: IsoDate) => string
  daysWithOrders?: ReadonlySet<IsoDate>
}>()
const emit = defineEmits<{ choose: [day: IsoDate] }>()

const weeks = computed(() => monthWeeks(props.month))
</script>

<template>
  <table class="w-full table-fixed border-collapse">
    <tbody>
      <tr v-for="(week, index) in weeks" :key="index">
        <td v-for="(day, column) in week" :key="column" class="p-0 text-center">
          <button
            v-if="day"
            type="button"
            class="pressable tabular relative flex h-11 w-full items-center justify-center rounded-lg text-base font-semibold disabled:font-normal disabled:text-faint disabled:opacity-60"
            :class="look(day)"
            :aria-label="label(day)"
            :aria-pressed="day === marked"
            :disabled="!allowed(day)"
            :tabindex="day === current ? 0 : -1"
            @click="emit('choose', day)"
          >
            <span :class="day === today ? 'border-b-2 border-current' : ''">{{ Number(day.slice(8)) }}</span>
            <span v-if="daysWithOrders?.has(day)" class="absolute bottom-1 size-1.5 rounded-full bg-current" aria-hidden="true" />
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
