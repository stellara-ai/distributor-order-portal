<script setup lang="ts">
import { DEFAULT_TIME } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import { useDesk } from '@/shared/useDesk'
import DayChips from './DayChips.vue'
import TimeSelect from './TimeSelect.vue'

/**
 * The person's reminder to order at this location: the days and the time. It comes only on a day no
 * order is in by then. Opened with what is set, or what the location's orders suggest.
 * On a desk (owner, 2026-12-12) a dialog of its own: its alarm and title, the rule in words, the days as soft chips
 * and the time from a list of half hours, then Turn off at the left (only while on) and the save at the right.
 */
const props = defineProps<{ on: boolean; saving: boolean; failed: boolean }>()
const emit = defineEmits<{ save: [values: { days: Weekday[]; at: string }] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const days = ref<Weekday[]>([])
const at = ref(DEFAULT_TIME)
const valid = computed(() => days.value.length > 0 && /^\d\d:\d\d$/.test(at.value))
const desk = useDesk()
/** Every half hour of the day, and the time already set if it falls between. */
const times = computed(() => {
  const half = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
  return half.includes(at.value) ? half : [...half, at.value].sort()
})

defineExpose({
  open(start: { days: Weekday[]; at: string }) {
    days.value = [...start.days]
    at.value = start.at
    sheet.value?.open()
  },
  close: () => sheet.value?.close(),
})
</script>

<template>
  <SheetDialog ref="sheet" :title="desk ? t('favorites.reminderDesk.title') : t('favorites.reminderTitle')">
    <template v-if="desk" #header="{ close }">
      <div class="flex items-start gap-3 px-7 pt-6">
        <h2 class="flex min-w-0 flex-1 items-center gap-2.5 pt-1.5 text-[1.3125rem] leading-tight font-semibold [overflow-wrap:anywhere]">
          <AppIcon name="alarm" :size="24" class="shrink-0 text-brand-text" />
          {{ t('favorites.reminderDesk.title') }}
        </h2>
        <button type="button" autofocus class="pressable -mt-0.5 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-well active:bg-tap" :aria-label="t('order.close')" @click="close">
          <AppIcon name="close" />
        </button>
      </div>
    </template>
    <div v-if="desk" class="flex flex-col px-7 pt-2.5 pb-6">
      <p class="text-sm leading-relaxed text-muted">{{ t('favorites.reminderDesk.hint') }}</p>
      <div class="mt-6 flex flex-col gap-2.5">
        <span class="text-sm font-medium">{{ t('favorites.reminderDesk.days') }}</span>
        <DayChips v-model="days" soft :label="t('favorites.reminderDesk.days')" />
        <p v-if="days.length === 0" class="flex items-center gap-1.5 text-[0.8125rem] text-muted"><AppIcon name="info" :size="15" class="shrink-0" />{{ t('favorites.reminderDesk.needsDay') }}</p>
      </div>
      <label class="mt-6 flex flex-col gap-2.5">
        <span class="text-sm font-medium">{{ t('favorites.reminderDesk.time') }}</span>
        <TimeSelect v-model="at" :times="times" class="max-w-[13.5rem]" />
      </label>
      <p v-if="failed" class="mt-4 text-sm font-medium text-problem" role="alert">{{ t('favorites.failed') }}</p>
    </div>
    <div v-else class="flex flex-col gap-3 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5">
      <p class="text-muted">{{ t('favorites.reminderHint') }}</p>
      <DayChips v-model="days" :label="t('favorites.reminderDays')" />
      <label class="flex flex-col gap-1">
        <span class="font-semibold">{{ t('favorites.reminderAt') }}</span>
        <input v-model="at" type="time" step="1800" data-vaul-no-drag class="min-h-12 max-w-40 ui-field px-3 text-base" />
      </label>
      <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('favorites.failed') }}</p>
      <AsyncButton
        data-vaul-no-drag
        class="raised pressable mt-2 min-h-12 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60"
        :busy="saving"
        :disabled="!valid"
        :label="props.on ? t('favorites.save') : t('favorites.turnOn')"
        :busy-label="t('common.saving')"
        @click="emit('save', { days: [...days], at })"
      />
      <button v-if="props.on" type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap" :disabled="saving" @click="emit('save', { days: [], at })">
        {{ t('favorites.turnOff') }}
      </button>
    </div>
    <template v-if="desk" #footer>
      <div class="flex flex-wrap items-center gap-3 px-7 py-4">
        <button
          v-if="props.on"
          type="button"
          class="pressable -ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted hover:bg-well hover:text-ink active:bg-tap"
          :disabled="saving"
          @click="emit('save', { days: [], at })"
        >
          <AppIcon name="bell-off" :size="18" />
          {{ t('favorites.reminderDesk.turnOff') }}
        </button>
        <AsyncButton
          class="pressable ml-auto h-11 rounded-lg bg-brand px-5 text-[0.9375rem] font-medium text-on-brand hover:bg-brand-press active:bg-brand-press disabled:opacity-60"
          :busy="saving"
          :disabled="!valid"
          :label="props.on ? t('favorites.reminderDesk.saveChanges') : t('favorites.reminderDesk.enable')"
          :busy-label="t('common.saving')"
          @click="emit('save', { days: [...days], at })"
        />
      </div>
    </template>
  </SheetDialog>
</template>
