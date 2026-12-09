<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { EventChange, EventSetting, Level, Side } from '@core/events'
import AppIcon from '@/shared/AppIcon.vue'
import { eventMarks, useEventWords } from '@/shared/eventWords'
import { type ClosedReason, closedAt, type EventCell, type EventRow } from '../../../model/events'

/**
 * A level's events on a desk: one row per event, as the order history shows it, and one column per
 * setting, each a chip turned on or off where it is tapped. A level's own answer is solid; what it
 * follows from above is tinted with a dashed edge. The source most rows follow is said once above;
 * a row names its own only where it differs, and Reset sends the row back to it. A channel that is
 * closed (not sending yet, or off for the business) is faint and says why when tapped.
 */
const props = defineProps<{ rows: readonly EventRow[]; columns: readonly EventSetting[]; side: Side; closed: Partial<Record<EventSetting, ClosedReason>>; usual: readonly ('app' | Level)[]; disabled?: boolean }>()
const emit = defineEmits<{ change: [changes: EventChange[]]; reset: [row: EventRow]; why: [message: string] }>()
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
function flip(row: EventRow, cell: EventCell) {
  const reason = closedAt(props.closed, row, cell.setting)
  if (reason) emit('why', words.closed(reason, cell.setting))
  else emit('change', [{ side: props.side, event: row.event, setting: cell.setting, value: !cell.value }])
}
const toneOf = (row: EventRow, cell: EventCell) =>
  closedAt(props.closed, row, cell.setting)
    ? 'border border-dashed border-line bg-ground text-faint'
    : cell.own !== undefined
      ? cell.value
        ? 'bg-brand text-on-brand border border-brand'
        : 'raised border border-key-edge bg-key'
      : cell.value
        ? 'border-2 border-dashed border-brand bg-brand/15 text-brand-text'
        : 'border border-dashed border-line bg-ground'
const differs = (row: EventRow) => row.from.length !== props.usual.length || row.from.some((level, index) => level !== props.usual[index])
const sourceOf = (row: EventRow) => (row.own ? t('events.own') : differs(row) ? row.from.map((level) => words.from(level)).join(' · ') : '')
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
          <span v-if="closed[setting]" class="block text-[0.6875rem] leading-tight" :class="closed[setting] === 'soon' ? 'text-waiting' : 'text-muted'">{{ words.closedShort(closed[setting]) }}</span>
        </th>
      </tr>
    </thead>
    <tbody>
      <template v-for="row in rows" :key="row.event">
      <tr v-if="row.account">
        <th :colspan="columns.length + 1" scope="rowgroup" class="border-t border-line px-4 pt-5 pb-2 text-left text-xs font-semibold text-muted">{{ t('events.groups.account') }}</th>
      </tr>
      <tr class="align-middle">
        <th scope="row" class="border-t border-line px-4 py-2 text-left font-normal">
          <span class="flex items-center gap-3">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-lg hc:outline-1 hc:outline-current" :class="eventMarks[row.event].tone" aria-hidden="true">
              <AppIcon :name="eventMarks[row.event].icon" :size="16" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold [overflow-wrap:anywhere]">{{ words.name(row.event) }}</span>
              <span v-if="sourceOf(row)" class="block text-xs text-muted [overflow-wrap:anywhere]">{{ sourceOf(row) }}</span>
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
            :class="toneOf(row, cellOf(row, setting) as EventCell)"
            :aria-pressed="cellOf(row, setting)?.value"
            :aria-disabled="closedAt(closed, row, setting) ? true : undefined"
            :aria-label="`${words.name(row.event)}, ${words.column(setting)}`"
            :disabled="disabled"
            @click="flip(row, cellOf(row, setting) as EventCell)"
          >
            <AppIcon v-if="cellOf(row, setting)?.value" name="check" :size="20" />
          </button>
        </td>
      </tr>
      </template>
    </tbody>
  </table>
</template>
