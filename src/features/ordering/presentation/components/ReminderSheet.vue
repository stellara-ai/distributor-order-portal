<script setup lang="ts">
import { DEFAULT_TIME } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import DayChips from './DayChips.vue'

/**
 * The person's reminder to order at this location: the days and the time. It comes only on a day no
 * order is in by then. Opened with what is set, or what the location's orders suggest.
 */
const props = defineProps<{ on: boolean; saving: boolean; failed: boolean }>()
const emit = defineEmits<{ save: [values: { days: Weekday[]; at: string }] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const days = ref<Weekday[]>([])
const at = ref(DEFAULT_TIME)
const valid = computed(() => days.value.length > 0 && /^\d\d:\d\d$/.test(at.value))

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
  <SheetDialog ref="sheet" :title="t('favorites.reminderTitle')">
    <div class="flex flex-col gap-3 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5">
      <p class="text-muted">{{ t('favorites.reminderHint') }}</p>
      <DayChips v-model="days" :label="t('favorites.reminderDays')" />
      <label class="flex flex-col gap-1">
        <span class="font-semibold">{{ t('favorites.reminderAt') }}</span>
        <input v-model="at" type="time" step="1800" data-vaul-no-drag class="min-h-12 max-w-40 rounded-lg border border-edge bg-ground px-3 text-base" />
      </label>
      <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('favorites.failed') }}</p>
      <AsyncButton
        data-vaul-no-drag
        class="raised pressable mt-2 min-h-12 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60"
        :busy="saving"
        :disabled="!valid"
        :label="props.on ? t('favorites.save') : t('favorites.turnOn')"
        :busy-label="t('common.saving')"
        @click="emit('save', { days, at })"
      />
      <button v-if="props.on" type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap" :disabled="saving" @click="emit('save', { days: [], at })">
        {{ t('favorites.turnOff') }}
      </button>
    </div>
  </SheetDialog>
</template>
