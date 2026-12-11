<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { daysBetween, type IsoDate } from '@core/ordering'
import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * The day the driver is looking at, as the bar's title: "Today" with a small arrow. It opens a
 * drawer from the bottom with today and the next delivery days that have orders, the one shown
 * marked as chosen. With only today, it is the title alone.
 */
const props = defineProps<{ days: IsoDate[]; today: IsoDate; chosen: IsoDate | undefined }>()
const emit = defineEmits<{ choose: [day: IsoDate] }>()

const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')

function label(day: IsoDate): string {
  const ahead = daysBetween(props.today, day)
  if (ahead === 0) return t('drive.today')
  return ahead === 1 ? t('drive.tomorrow') : format.day(day)
}

function pick(day: IsoDate) {
  sheet.value?.close()
  emit('choose', day)
}
</script>

<template>
  <button
    v-if="days.length > 1"
    type="button"
    class="pressable flex min-h-12 min-w-0 items-center gap-1 rounded-lg px-2 text-left ui-bar-button"
    :aria-label="t('drive.dayMenu', { day: label(chosen ?? today) })"
    @click="sheet?.open()"
  >
    <span class="truncate text-xl font-bold">{{ label(chosen ?? today) }}</span>
    <AppIcon name="chevron-down" :size="22" class="shrink-0" />
  </button>
  <p v-else class="flex min-h-12 min-w-0 items-center truncate px-2 text-xl font-bold">{{ label(today) }}</p>

  <SheetDialog width="compact" ref="sheet" :title="t('drive.day')">
    <ul class="divide-y divide-line px-2 pt-1 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="day in days" :key="day">
        <button
          type="button"
          class="pressable flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-lg font-semibold active:bg-tap"
          :class="{ 'ui-chosen-card': day === chosen }"
          :aria-pressed="day === chosen"
          @click="pick(day)"
        >
          <span>{{ label(day) }}</span>
          <AppIcon v-if="day === chosen" name="check" class="text-brand-text" />
        </button>
      </li>
    </ul>
  </SheetDialog>
</template>
