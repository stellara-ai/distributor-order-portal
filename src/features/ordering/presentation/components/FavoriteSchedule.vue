<script setup lang="ts">
import type { Weekday } from '@core/ordering'
import { useId } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import DayChips from './DayChips.vue'
import { sayTime } from './scheduleWords'

/**
 * A saved order's schedule in a wide dialog: sending on its own first, then its days and time, worded by
 * what they do. Sending on its own, they are the days it sends and when; otherwise the days it is ready
 * for the person to check and send, from when. Never says nothing sends while it does.
 */
defineProps<{
  /** Sending on its own as the form has it. */
  auto: boolean
  /** Whether it may send on its own, and who set it; none where the business does not allow it. */
  autoSend?: { on: boolean; by?: string }
  saving: boolean
  times: string[]
  cutoff: string | null
}>()
const emit = defineEmits<{ flip: [] }>()
const days = defineModel<Weekday[]>('days', { required: true })
const at = defineModel<string>('at', { required: true })

const { t, locale } = useI18n()
const ids = useId()
</script>

<template>
  <section class="flex flex-col gap-6" :aria-labelledby="`${ids}-schedule`">
    <h3 :id="`${ids}-schedule`" class="flex items-center gap-2 text-[1.0625rem] font-medium">
      <AppIcon name="calendar-days" :size="20" class="shrink-0 text-muted" />
      {{ t('favorites.dialog.schedule') }}
    </h3>
    <div v-if="autoSend" class="-my-2">
      <ToggleSwitch
        flush
        :label="t('favorites.card.auto')"
        :hint="days.length === 0 ? t('favorites.auto.needsDay') : t('favorites.auto.hint')"
        :on="auto"
        :disabled="saving || days.length === 0"
        @flip="emit('flip')"
      />
      <p v-if="auto && autoSend.by" class="text-[0.8125rem] text-muted">{{ t('favorites.auto.setBy', { name: autoSend.by }) }}</p>
    </div>
    <div class="flex flex-col gap-2">
      <span :id="`${ids}-days`" class="text-sm font-medium">{{ auto ? t('favorites.dialog.daysAuto') : t('favorites.dialog.daysReview') }}</span>
      <DayChips v-model="days" soft :label="auto ? t('favorites.dialog.daysAuto') : t('favorites.dialog.daysReview')" />
      <p v-if="!auto" class="text-[0.8125rem] text-muted">{{ t('favorites.daysHint') }}</p>
    </div>
    <label v-if="days.length > 0" class="flex flex-col gap-2">
      <span class="text-sm font-medium">{{ auto ? t('favorites.dialog.timeAuto') : t('favorites.dialog.timeReview') }}</span>
      <span class="relative w-full max-w-64">
        <AppIcon name="clock" :size="18" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <select v-model="at" class="h-11 w-full ui-field pr-3 pl-10 text-[0.9375rem]">
          <option v-for="time in times" :key="time" :value="time">{{ sayTime(time, locale) }}</option>
        </select>
      </span>
      <span v-if="cutoff" class="text-[0.8125rem] text-muted">{{ t('favorites.dialog.closes', { time: sayTime(cutoff, locale) }) }}</span>
    </label>
  </section>
</template>
