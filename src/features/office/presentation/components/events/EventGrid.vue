<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { EventChange, EventSetting, Side } from '@core/events'
import AppIcon from '@/shared/AppIcon.vue'
import { eventMarks, useEventWords } from '@/shared/eventWords'
import type { EventCell, EventRow } from '../../../model/events'

/**
 * A level's events on a desk: one row per event, as the order history shows it, and one column per
 * setting, each a chip turned on or off where it is tapped. A level's own answer is solid; what it
 * follows from above is tinted with a dashed edge, its source named under the event, and Reset
 * sends the row back to it. Nothing is locked.
 */
const props = defineProps<{ rows: readonly EventRow[]; columns: readonly EventSetting[]; side: Side; soon: readonly EventSetting[]; disabled?: boolean }>()
const emit = defineEmits<{ change: [changes: EventChange[]]; reset: [row: EventRow] }>()
const { t } = useI18n()
const words = useEventWords()

const cellOf = (row: EventRow, setting: EventSetting) => row.cells.find((cell) => cell.setting === setting)
const groupOf = (setting: EventSetting) => (setting === 'office' || setting === 'drivers' ? 'goesTo' : setting === 'page' || setting === 'who' ? undefined : 'tellBy')
/** The header's groups over the columns: none over the order page and Show who; Goes to; Tell by. */
const groups = computed(() => {
  const spans: { key: string; label?: string; span: number }[] = []
  for (const setting of props.columns) {
    const group = groupOf(setting)
    const last = spans.at(-1)
    if (last && group !== undefined && last.key === group) last.span += 1
    else spans.push({ key: group ?? setting, label: group === 'goesTo' ? t('events.groups.goesTo') : group === 'tellBy' ? t('events.groups.tellBy') : undefined, span: 1 })
  }
  return spans
})
const flip = (row: EventRow, cell: EventCell) => emit('change', [{ side: props.side, event: row.event, setting: cell.setting, value: !cell.value }])
const toneOf = (cell: EventCell) =>
  cell.own !== undefined
    ? cell.value
      ? 'bg-brand text-on-brand border border-brand'
      : 'raised border border-key-edge bg-key'
    : cell.value
      ? 'border border-dashed border-brand-edge bg-brand-tint text-brand-text'
      : 'border border-dashed border-line-strong bg-ground'
const sourceOf = (row: EventRow) => row.from.map((level) => words.from(level)).join(' · ')
</script>

<template>
  <table class="w-full border-separate border-spacing-0 text-sm">
    <thead>
      <tr>
        <td />
        <th v-for="group in groups" :key="group.key" :colspan="group.span" scope="colgroup" class="px-1 pt-2 text-xs font-semibold">
          <span v-if="group.label" class="block border-b border-line-strong pb-1">{{ group.label }}</span>
        </th>
      </tr>
      <tr>
        <th scope="col" class="px-4 py-2 text-left align-bottom font-semibold text-muted">{{ t('events.event') }}</th>
        <th v-for="setting in columns" :key="setting" scope="col" class="w-14 px-1 py-2 text-center align-bottom text-xs font-semibold text-muted">
          <span class="block leading-tight">{{ words.column(setting) }}</span>
          <span v-if="soon.includes(setting)" class="block text-[0.6875rem] leading-tight text-waiting">{{ t('events.soon') }}</span>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="row.event" class="align-middle">
        <th scope="row" class="border-t border-line px-4 py-2 text-left font-normal">
          <span class="flex items-center gap-3">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-lg hc:outline-1 hc:outline-current" :class="eventMarks[row.event].tone" aria-hidden="true">
              <AppIcon :name="eventMarks[row.event].icon" :size="16" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold [overflow-wrap:anywhere]">{{ words.name(row.event) }}</span>
              <span class="block text-xs text-muted [overflow-wrap:anywhere]">{{ row.own ? t('events.own') : sourceOf(row) }}</span>
            </span>
            <button v-if="row.own" type="button" class="pressable min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-secondary-text active:bg-tap disabled:opacity-60" :disabled="disabled" @click="emit('reset', row)">
              {{ t('events.reset') }}
            </button>
          </span>
        </th>
        <td v-for="setting in columns" :key="setting" class="border-t border-line px-1 py-2 text-center">
          <button
            v-if="cellOf(row, setting)"
            type="button"
            class="pressable mx-auto flex size-11 items-center justify-center rounded-lg disabled:opacity-60"
            :class="toneOf(cellOf(row, setting) as EventCell)"
            :aria-pressed="cellOf(row, setting)?.value"
            :aria-label="`${words.name(row.event)}, ${words.column(setting)}`"
            :disabled="disabled"
            @click="flip(row, cellOf(row, setting) as EventCell)"
          >
            <AppIcon v-if="cellOf(row, setting)?.value" name="check" :size="20" />
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
