<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { latestDeliveryDay } from '@core/delivery'
import { daysBetween, type IsoDate } from '@core/ordering'

import AppIcon from './AppIcon.vue'
import { monthWeeks, shiftDay, shiftMonth } from './calendar'
import { useFormat } from './format'
import SheetDialog from './SheetDialog.vue'

/**
 * A month at a time, to choose a delivery day. A tap chooses and closes. Days that are
 * not allowed are switched off. The arrow keys move between the days that can be chosen.
 * With `commit`, a change others are told about: a tap only picks the day, and the button
 * at the foot, naming the move, makes it; closing changes nothing. The day it is on now
 * stays outlined beside the one picked, and the day first asked for is dashed.
 */
const props = defineProps<{
  chosen: IsoDate
  today: IsoDate
  allowed: (day: IsoDate) => boolean
  /** Marked with a dot. */
  daysWithOrders?: ReadonlySet<IsoDate>
  /** The months it may show: today's to the latest delivery day unless given (a search reaches back). */
  earliest?: IsoDate
  latest?: IsoDate
  /** Its title; "Delivery day" unless given. */
  title?: string
  /** A line under the title: what is set now. */
  lead?: string
  /** The day first asked for, dashed, when the day has been moved since. */
  asked?: IsoDate
  /** The words of the button that makes the change to a picked day ("Move to Tue Dec 8"); without it, a tap chooses. */
  commit?: (day: IsoDate) => string
}>()
const emit = defineEmits<{ choose: [day: IsoDate] }>()

const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
const grid = useTemplateRef('grid')

const month = ref('')
/** The one day Tab stops on; the arrow keys move it. */
const current = ref<IsoDate>('')
/** With `commit`: the day picked, before the button makes it. */
const picked = ref<IsoDate>()
const marked = computed(() => picked.value ?? props.chosen)
const changed = computed(() => picked.value !== undefined && picked.value !== props.chosen)

const weeks = computed(() => (month.value ? monthWeeks(month.value) : []))
const first = computed(() => props.earliest ?? props.today)
const last = computed(() => props.latest ?? latestDeliveryDay(props.today))
const hasPrevious = computed(() => month.value > first.value.slice(0, 7))
const hasNext = computed(() => month.value < last.value.slice(0, 7))

/** Where the calendar opens: on the chosen day, or on the first that can be chosen when that one no longer can. */
function start(): IsoDate {
  if (props.allowed(props.chosen)) return props.chosen
  for (let day = props.today; day <= last.value; day = shiftDay(day, 1)) if (props.allowed(day)) return day
  return props.today
}

async function open() {
  current.value = start()
  picked.value = undefined
  month.value = current.value.slice(0, 7)
  sheet.value?.open()
  await focusCurrent()
}
defineExpose({ open })

async function focusCurrent() {
  await nextTick()
  grid.value?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
}

function showMonth(next: string) {
  month.value = next
  // Tab still finds a day in the month now shown.
  current.value = weeks.value.flat().find((day) => day !== null && props.allowed(day)) ?? current.value
}

const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

function onKeydown(event: KeyboardEvent) {
  const step = steps[event.key]
  if (step === undefined) return
  event.preventDefault()
  let day = shiftDay(current.value, step)
  // Past a day that is switched off, to the next one that is not.
  while (!props.allowed(day) && day > props.today && day <= latestDeliveryDay(props.today)) day = shiftDay(day, step)
  if (!props.allowed(day)) return
  current.value = day
  month.value = day.slice(0, 7)
  focusCurrent()
}

function choose(day: IsoDate) {
  if (props.commit) {
    picked.value = day
    current.value = day
    return
  }
  emit('choose', day)
  sheet.value?.close()
}

function make() {
  if (!changed.value || picked.value === undefined) return
  emit('choose', picked.value)
  sheet.value?.close()
}

function look(day: IsoDate): string {
  if (day === marked.value && props.allowed(day)) return 'bg-brand text-on-brand'
  if (day === props.chosen) return 'border-2 border-edge active:bg-well'
  if (day === props.asked) return 'border-2 border-dashed border-edge active:bg-well'
  return 'active:bg-well'
}

function label(day: IsoDate): string {
  const parts = [format.spokenDay(day)]
  if (daysBetween(props.today, day) === 0) parts.push(t('order.otherDate.today'))
  if (props.commit && day === props.chosen) parts.push(t('order.otherDate.now'))
  if (day === props.asked) parts.push(t('order.otherDate.asked'))
  if (props.daysWithOrders?.has(day)) parts.push(t('order.sameDay.tile'))
  return parts.join(', ')
}
</script>

<template>
  <SheetDialog ref="sheet" :title="title ?? t('order.deliveryDay')">
    <div class="px-1.5 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-4">
      <p v-if="lead" class="px-2.5 pb-1 text-base text-muted sm:px-1">{{ lead }}</p>
      <div class="flex items-center justify-between">
        <button
          type="button"
          class="pressable flex size-11 items-center justify-center rounded-lg active:bg-well disabled:text-line"
          :aria-label="t('order.otherDate.previous')"
          :disabled="!hasPrevious"
          @click="showMonth(shiftMonth(month, -1))"
        >
          <AppIcon name="chevron-left" />
        </button>
        <p class="text-base font-bold" aria-live="polite">{{ month ? format.month(month) : '' }}</p>
        <button
          type="button"
          class="pressable flex size-11 items-center justify-center rounded-lg active:bg-well disabled:text-line"
          :aria-label="t('order.otherDate.next')"
          :disabled="!hasNext"
          @click="showMonth(shiftMonth(month, 1))"
        >
          <AppIcon name="chevron-right" />
        </button>
      </div>
      <table ref="grid" class="mt-1 w-full table-fixed border-collapse" @keydown="onKeydown">
        <thead>
          <tr>
            <!-- A week known to start on a Sunday, for the names of the days. -->
            <th v-for="offset in 7" :key="offset" scope="col" class="h-8 text-xs font-semibold text-muted">
              {{ format.weekday(shiftDay('2026-11-01', offset - 1)) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(week, index) in weeks" :key="index">
            <td v-for="(day, column) in week" :key="column" class="p-0 text-center">
              <button
                v-if="day"
                type="button"
                class="pressable tabular relative flex h-11 w-full items-center justify-center rounded-lg text-base font-semibold disabled:font-normal disabled:text-faint disabled:opacity-60"
                :class="look(day)"
                :aria-label="label(day)"
                :aria-pressed="day === marked"
                :disabled="!allowed(day)"
                :tabindex="day === current ? 0 : -1"
                @click="choose(day)"
              >
                <span :class="day === today ? 'border-b-2 border-current' : ''">{{ Number(day.slice(8)) }}</span>
                <span v-if="daysWithOrders?.has(day)" class="absolute bottom-1 size-1.5 rounded-full bg-current" aria-hidden="true" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <button
        v-if="commit"
        type="button"
        class="pressable mx-1.5 mt-3 flex min-h-12 w-[calc(100%-0.75rem)] items-center justify-center rounded-lg bg-brand px-4 text-base font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-muted sm:mx-0 sm:w-full"
        :disabled="!changed"
        @click="make"
      >
        {{ changed && picked ? commit(picked) : t('order.otherDate.pick') }}
      </button>
    </div>
  </SheetDialog>
</template>
