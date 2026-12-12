<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ClockTime, DeliveryPeriod, DeliveryTimeChoice, TimeRange } from '@core/delivery'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import { hoursText } from '@/shared/hours'
import SheetDialog from '@/shared/SheetDialog.vue'
import ChosenCheck from './ChosenCheck.vue'
import { chosenTile, otherTile } from './tiles'

/**
 * What the office lets a chef ask for, as tiles: any time, its times of day, and an
 * exact time, which opens the list of half hours. Any time is where an order starts.
 */
const props = defineProps<{
  /** Null is any time; undefined when the time chosen is no longer offered. */
  chosen: DeliveryTimeChoice | null | undefined
  periods: (TimeRange & { period: DeliveryPeriod })[]
  exactTimes: ClockTime[]
  locked: boolean
}>()
const emit = defineEmits<{ choose: [time: DeliveryTimeChoice | null] }>()

const { t } = useI18n()
const format = useFormat()
const { periodLabel } = useDeliveryTime()
const sheet = useTemplateRef('sheet')
const list = useTemplateRef('list')

const exactAt = computed(() => (props.chosen?.kind === 'exact' ? props.chosen.at : undefined))
const tiles = computed(() => [
  { key: 'any', label: t('deliveryTime.any'), hours: undefined, time: null },
  ...props.periods.map((range) => ({
    key: range.period,
    label: periodLabel(range.period),
    hours: hoursText(range),
    time: { kind: 'period' as const, period: range.period },
  })),
])
const count = computed(() => tiles.value.length + (props.exactTimes.length > 0 ? 1 : 0))

function isChosen(time: DeliveryTimeChoice | null): boolean {
  if (time === null || props.chosen === null) return time === props.chosen
  return time.kind === 'period' && props.chosen?.kind === 'period' && props.chosen.period === time.period
}

async function openTimes() {
  sheet.value?.open()
  await nextTick()
  const at = list.value?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? list.value?.querySelector('button')
  at?.focus()
  at?.scrollIntoView({ block: 'center' })
}

function chooseExact(at: ClockTime) {
  emit('choose', { kind: 'exact', at })
  sheet.value?.close()
}

const tile =
  'pressable relative flex min-w-0 flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-center leading-tight desk:min-h-16'
const on = chosenTile
const off = otherTile
</script>

<template>
  <fieldset :disabled="locked" class="disabled:opacity-60">
    <legend class="quiet-label desk:text-sm desk:font-medium desk:text-ink"><span class="desk:hidden">{{ t('deliveryTime.label') }}</span><span class="hidden desk:inline">{{ t('deliveryTime.window') }}</span></legend>
    <!-- An odd number of tiles: Any time takes the first line, so the rest pair up. -->
    <div class="mt-2 grid grid-cols-2 gap-2 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
      <label
        v-for="(item, index) in tiles"
        :key="item.key"
        :class="[tile, isChosen(item.time) ? on : off, index === 0 && count % 2 === 1 ? 'col-span-2 min-h-12 sm:col-span-1 sm:min-h-14' : 'min-h-14']"
        class="cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-text"
      >
        <input
          type="radio"
          name="delivery-time"
          class="absolute inset-0 size-full cursor-pointer opacity-0"
          :checked="isChosen(item.time)"
          @change="emit('choose', item.time)"
        />
        <span class="text-[1rem] leading-tight font-bold desk:text-[0.9375rem]" :class="isChosen(item.time) ? 'desk:font-medium' : 'desk:font-normal'">{{ item.label }}</span>
        <span v-if="item.hours" class="tabular text-sm text-balance desk:text-[0.8125rem]">{{ item.hours }}</span>
        <ChosenCheck v-if="isChosen(item.time)" />
      </label>
      <button v-if="exactTimes.length > 0" type="button" aria-haspopup="dialog" :class="[tile, 'min-h-14', exactAt ? on : off]" @click="openTimes">
        <span class="text-[1rem] leading-tight font-bold desk:text-[0.9375rem]" :class="exactAt ? 'desk:font-medium' : 'desk:font-normal'">{{ t('deliveryTime.exact') }}</span>
        <ChosenCheck v-if="exactAt" />
        <span v-if="exactAt" class="tabular text-sm">{{ t('deliveryTime.chosenExact', { time: format.time(exactAt) }) }}</span>
      </button>
    </div>
    <SheetDialog ref="sheet" :title="t('deliveryTime.exact')">
      <div ref="list" class="grid grid-cols-3 gap-2 px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
        <button
          v-for="at in exactTimes"
          :key="at"
          type="button"
          class="pressable tabular flex min-h-12 items-center justify-center rounded-lg border px-1 text-base leading-tight font-semibold"
          :class="at === exactAt ? on : off"
          :aria-pressed="at === exactAt"
          @click="chooseExact(at)"
        >
          {{ format.time(at) }}
        </button>
      </div>
    </SheetDialog>
  </fieldset>
</template>
