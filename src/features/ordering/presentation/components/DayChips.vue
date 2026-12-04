<script setup lang="ts">
import { weekdays } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/** The days of the week as chips, Monday first; any number may be on. */
const props = defineProps<{ label: string }>()
const days = defineModel<Weekday[]>({ required: true })

const { locale } = useI18n()
// 2026-11-22 was a Sunday: adding the weekday gives that day.
const week = computed(() => weekdays.map((day) => ({ day, name: new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 22 + day))) })))

function toggle(day: Weekday) {
  days.value = days.value.includes(day) ? days.value.filter((kept) => kept !== day) : [...days.value, day].sort((a, b) => a - b)
}
</script>

<template>
  <div class="grid grid-cols-7 gap-1 @max-[21rem]/app:grid-cols-4" role="group" :aria-label="props.label">
    <button
      v-for="{ day, name } in week"
      :key="day"
      type="button"
      class="pressable min-h-11 min-w-0 rounded-lg px-1 font-semibold capitalize"
      :class="days.includes(day) ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
      :aria-pressed="days.includes(day)"
      data-vaul-no-drag
      @click="toggle(day)"
    >
      {{ name }}
    </button>
  </div>
</template>
