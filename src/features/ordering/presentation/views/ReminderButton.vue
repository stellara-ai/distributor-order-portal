<script setup lang="ts">
import { DEFAULT_TIME, type Reminder } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import ReminderSheet from '../components/ReminderSheet.vue'
import { sayDays, sayTime } from '../components/scheduleWords'
import { useFavorites } from './useFavorites'
import { useOrder } from './useOrder'

/**
 * The person's reminder to order, a line under the order in its panel (a desk) or drawer (a phone): moved out
 * of the top bar so the bell is the only thing there that tells (owner, 2026-12-12). Off, "Remind me to order";
 * on, its days and time beside a green clock with a check, so it is never forgotten. It opens its days and
 * time. Shown where the business allows reminders, or while one is on, so it can always be turned off.
 */
const { t, locale } = useI18n()
const order = useOrder()
const favorites = useFavorites(order)
const sheet = useTemplateRef('sheet')
const failed = ref(false)

const reminder = favorites.reminder
const shown = computed(() => order.may.value.place && (order.features.value.reminders || reminder.value !== null))
const label = computed(() =>
  reminder.value ? t('favorites.reminderBarOn', { when: `${sayDays(reminder.value.days, locale.value)} · ${sayTime(reminder.value.at, locale.value)}` }) : t('favorites.remindMe'),
)

function open() {
  failed.value = false
  const start = reminder.value ?? favorites.pattern.value ?? { days: [], at: DEFAULT_TIME }
  sheet.value?.open({ days: start.days, at: start.at })
}

async function save(values: { days: Weekday[]; at: string }) {
  const locationId = order.locationId.value
  if (!locationId) return
  const kept: Reminder = { locationId, ...values }
  failed.value = false
  try {
    await favorites.write.mutateAsync({ kind: 'reminder', reminder: kept })
    sheet.value?.close()
  } catch {
    failed.value = true
  }
}
</script>

<template>
  <template v-if="shown">
    <button
      type="button"
      class="pressable mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm active:bg-well hover:bg-well"
      :class="reminder ? 'text-ink' : 'text-muted'"
      @click="open"
    >
      <!-- Set, a check in the clock, green as a confirmed badge is (owner, 2026-12-11). -->
      <span class="grid size-7 shrink-0 place-items-center rounded-full" :class="reminder ? 'bg-ok-tint text-ok' : ''">
        <AppIcon :name="reminder ? 'alarmCheck' : 'alarm'" :size="18" />
      </span>
      <span class="min-w-0 [overflow-wrap:anywhere]">{{ label }}</span>
    </button>
    <ReminderSheet ref="sheet" :on="reminder !== null" :saving="favorites.write.isPending.value" :failed="failed" @save="save" />
  </template>
</template>
