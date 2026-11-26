<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { daysBetween, type IsoDate } from '@core/ordering'
import { useFormat } from '@/shared/format'

/** Today, then the next delivery days that have orders: one big button each, the chosen one filled. */
defineProps<{ days: IsoDate[]; today: IsoDate; chosen: IsoDate | undefined }>()
const emit = defineEmits<{ choose: [day: IsoDate] }>()

const { t } = useI18n()
const format = useFormat()

function label(day: IsoDate, today: IsoDate): string {
  const ahead = daysBetween(today, day)
  if (ahead === 0) return t('drive.today')
  return ahead === 1 ? t('drive.tomorrow') : format.day(day)
}
</script>

<template>
  <div class="flex gap-2 overflow-x-auto" role="group" :aria-label="t('drive.day')">
    <button
      v-for="day in days"
      :key="day"
      type="button"
      class="pressable min-h-12 shrink-0 rounded-full px-5 text-base font-semibold whitespace-nowrap"
      :class="day === chosen ? 'bg-brand text-on-brand' : 'border border-line bg-chosen text-ink active:bg-tap'"
      :aria-pressed="day === chosen"
      @click="emit('choose', day)"
    >
      {{ label(day, today) }}
    </button>
  </div>
</template>
