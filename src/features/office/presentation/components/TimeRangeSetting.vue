<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { halfHours, type OfferedRange } from '@core/delivery'

import { useFormat } from '@/shared/format'

/** One range the office offers or not: a switch, and its hours while it is on. */
const props = defineProps<{ label: string; hint?: string; range: OfferedRange; broken: boolean }>()
const emit = defineEmits<{ change: [range: OfferedRange] }>()

const { t } = useI18n()
const format = useFormat()

/** Every half hour of the day, plus the saved time when it is between two. */
function hoursWith(saved: string): string[] {
  return [...new Set([...halfHours({ from: '00:00', to: '23:30' }), saved])].sort()
}

const ends = ['from', 'to'] as const
function endLabel(end: 'from' | 'to'): string {
  return end === 'from' ? t('office.deliveryTimes.from') : t('office.deliveryTimes.to')
}

function setEnd(end: 'from' | 'to', event: Event) {
  emit('change', { ...props.range, [end]: (event.target as HTMLSelectElement).value })
}
</script>

<template>
  <div class="border-b border-line py-2" role="group" :aria-label="label">
    <button
      type="button"
      role="switch"
      :aria-checked="range.offered"
      class="pressable flex min-h-12 w-full items-center gap-3 text-left"
      @click="emit('change', { ...range, offered: !range.offered })"
    >
      <span class="min-w-0 flex-1">
        <span class="block text-base font-semibold">{{ label }}</span>
        <span v-if="hint" class="block text-sm text-muted">{{ hint }}</span>
      </span>
      <span
        class="flex h-7 w-12 shrink-0 items-center rounded-full border-2 px-0.5"
        :class="range.offered ? 'justify-end border-brand bg-brand' : 'justify-start border-edge bg-well'"
        aria-hidden="true"
      >
        <span class="size-5 rounded-full" :class="range.offered ? 'bg-on-brand' : 'bg-edge'" />
      </span>
    </button>
    <div v-if="range.offered" class="grid grid-cols-2 gap-3 pt-1 pb-2 @max-[19rem]/app:grid-cols-1">
      <label v-for="end in ends" :key="end" class="block min-w-0">
        <span class="text-sm text-muted">{{ endLabel(end) }}</span>
        <select
          :value="range[end]"
          class="tabular mt-1 block h-12 w-full rounded-lg border bg-ground px-2 text-base"
          :class="broken ? 'border-problem' : 'border-edge'"
          :aria-invalid="broken"
          @change="setEnd(end, $event)"
        >
          <option v-for="at in hoursWith(range[end])" :key="at" :value="at">{{ format.time(at) }}</option>
        </select>
      </label>
      <p v-if="broken" class="col-span-full text-sm font-semibold text-problem" role="alert">{{ t('office.deliveryTimes.fix') }}</p>
    </div>
  </div>
</template>
