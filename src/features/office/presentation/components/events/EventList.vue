<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { EventChange, EventSetting, OrderEvent, Side } from '@core/events'
import AppIcon from '@/shared/AppIcon.vue'
import { eventMarks, useEventWords } from '@/shared/eventWords'
import SheetDialog from '@/shared/SheetDialog.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import { vListKeys } from '@/shared/listKeys'
import { type ClosedReason, closedAt, type EventCell, type EventRow } from '../../../model/events'

/**
 * A level's events on a phone: one row per event, as the order history shows it, saying what is on;
 * tapping one opens its settings in a sheet, each a switch with where its answer comes from, and
 * Reset where the level answers for itself.
 */
const props = defineProps<{ rows: readonly EventRow[]; side: Side; closed: Partial<Record<EventSetting, ClosedReason>>; disabled?: boolean }>()
const emit = defineEmits<{ change: [changes: EventChange[]]; reset: [row: EventRow] }>()
const { t } = useI18n()
const words = useEventWords()
const sheet = useTemplateRef('sheet')
const openEvent = ref<OrderEvent>()
const open = computed(() => props.rows.find((row) => row.event === openEvent.value))

const summary = (row: EventRow) => {
  const on = row.cells.filter((cell) => cell.value && !closedAt(props.closed, row, cell.setting)).map((cell) => words.column(cell.setting))
  return on.length === 0 ? t('events.off') : on.join(' · ')
}
const hintOf = (row: EventRow, cell: EventCell) => {
  const reason = closedAt(props.closed, row, cell.setting)
  if (reason) return words.closed(reason, cell.setting)
  return [words.hint(cell.setting), cell.own === undefined ? words.from(cell.from) : t('events.own')].join(' · ')
}
function show(row: EventRow) {
  openEvent.value = row.event
  sheet.value?.open()
}
</script>

<template>
  <ul v-list-keys class="divide-y divide-line">
    <li v-for="row in rows" :key="row.event">
      <p v-if="row.account" class="px-4 pt-5 pb-2 text-xs font-semibold text-muted">{{ t('events.groups.account') }}</p>
      <button type="button" class="pressable flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-tap" @click="show(row)">
        <span class="flex size-8 shrink-0 items-center justify-center rounded-lg hc:outline-1 hc:outline-current" :class="eventMarks[row.event].tone" aria-hidden="true">
          <AppIcon :name="eventMarks[row.event].icon" :size="18" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block font-semibold [overflow-wrap:anywhere]">{{ words.name(row.event) }}</span>
          <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ summary(row) }}</span>
        </span>
        <AppIcon name="chevron-right" :size="20" class="shrink-0 text-muted" />
      </button>
    </li>
  </ul>
  <SheetDialog ref="sheet" :title="open ? words.name(open.event) : ''">
    <div v-if="open" class="divide-y divide-line pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <ToggleSwitch
        v-for="cell in open.cells"
        :key="cell.setting"
        :label="words.column(cell.setting)"
        :hint="hintOf(open, cell)"
        :on="cell.value && !closedAt(closed, open, cell.setting)"
        :disabled="disabled || Boolean(closedAt(closed, open, cell.setting))"
        @flip="emit('change', [{ side, event: open.event, setting: cell.setting, value: !cell.value }])"
      />
      <div v-if="open.own" class="px-4 pt-3">
        <button type="button" class="raised pressable min-h-12 w-full rounded-lg border border-key-edge bg-key font-semibold active:bg-tap disabled:opacity-60" :disabled="disabled" @click="emit('reset', open)">
          {{ t('events.reset') }}
        </button>
      </div>
    </div>
  </SheetDialog>
</template>
