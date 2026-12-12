<script setup lang="ts">
import { weekdays } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * The days of the week as chips, Monday first; any number may be on. `soft` (a desk's dialog): a chosen day in a
 * light tint of the main color with an edge, medium weight and a small check, so it shows without the color; the rest plain.
 */
const props = defineProps<{ label: string; soft?: boolean }>()
const days = defineModel<Weekday[]>({ required: true })

const { locale } = useI18n()
// 2026-11-22 was a Sunday: adding the weekday gives that day.
const week = computed(() => weekdays.map((day) => ({ day, name: new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 22 + day))) })))

function toggle(day: Weekday) {
  days.value = days.value.includes(day) ? days.value.filter((kept) => kept !== day) : [...days.value, day].sort((a, b) => a - b)
}
</script>

<template>
  <div class="grid grid-cols-7 @max-[21rem]/app:grid-cols-4" :class="soft ? 'gap-1.5' : 'gap-1'" role="group" :aria-label="props.label">
    <button
      v-for="{ day, name } in week"
      :key="day"
      type="button"
      class="pressable min-h-11 min-w-0 rounded-lg px-1 capitalize"
      :class="
        soft
          ? days.includes(day)
            ? 'border border-brand-text/45 bg-brand-tint font-medium text-brand-text hc:font-bold'
            : 'border border-line-strong bg-transparent font-normal text-ink hover:bg-well active:bg-tap'
          : days.includes(day)
            ? 'bg-brand font-semibold text-on-brand'
            : 'raised border border-key-edge bg-key font-semibold active:bg-tap'
      "
      :aria-pressed="days.includes(day)"
      data-vaul-no-drag
      @click="toggle(day)"
    >
      <span class="inline-flex max-w-full items-center justify-center gap-1">
        <AppIcon v-if="soft && days.includes(day)" name="check" :size="14" class="stroke-2" />
        <span class="truncate">{{ name }}</span>
      </span>
    </button>
  </div>
</template>
