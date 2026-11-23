<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { latestDeliveryDay, mayDeliverOn } from '@core/delivery'
import { daysBetween, type IsoDate, type Weekday } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import { monthWeeks, shiftDay, shiftMonth } from '@/shared/calendar'
import { useFormat } from '@/shared/format'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * A month at a time, for a delivery day further off than the tiles. A tap chooses and
 * closes. Days the business does not deliver, or too far ahead, are switched off. The
 * arrow keys move between the days that can be chosen.
 */
const props = defineProps<{
  chosen: IsoDate
  today: IsoDate
  deliveryWeekdays: Weekday[]
  daysWithOrders: ReadonlySet<IsoDate>
}>()
const emit = defineEmits<{ choose: [day: IsoDate] }>()

const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
const grid = useTemplateRef('grid')

const month = ref('')
/** The one day Tab stops on; the arrow keys move it. */
const current = ref<IsoDate>('')

const weeks = computed(() => (month.value ? monthWeeks(month.value) : []))
const hasPrevious = computed(() => month.value > props.today.slice(0, 7))
const hasNext = computed(() => month.value < latestDeliveryDay(props.today).slice(0, 7))
const allowed = (day: IsoDate) => mayDeliverOn(day, props.today, props.deliveryWeekdays)

async function open() {
  month.value = props.chosen.slice(0, 7)
  current.value = props.chosen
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
  current.value = weeks.value.flat().find((day) => day !== null && allowed(day)) ?? current.value
}

const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

function onKeydown(event: KeyboardEvent) {
  const step = steps[event.key]
  if (step === undefined) return
  event.preventDefault()
  let day = shiftDay(current.value, step)
  // Past a day that is switched off, to the next one that is not.
  while (!allowed(day) && day > props.today && day <= latestDeliveryDay(props.today)) day = shiftDay(day, step)
  if (!allowed(day)) return
  current.value = day
  month.value = day.slice(0, 7)
  focusCurrent()
}

function choose(day: IsoDate) {
  emit('choose', day)
  sheet.value?.close()
}

function label(day: IsoDate): string {
  const parts = [format.day(day, 'long')]
  if (daysBetween(props.today, day) === 0) parts.push(t('order.otherDate.today'))
  if (props.daysWithOrders.has(day)) parts.push(t('order.sameDay.tile'))
  return parts.join(', ')
}
</script>

<template>
  <SheetDialog ref="sheet" :title="t('order.deliveryDay')">
    <div class="px-1.5 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-4">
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
                :class="day === chosen ? 'bg-brand text-on-brand' : 'active:bg-well'"
                :aria-label="label(day)"
                :aria-pressed="day === chosen"
                :disabled="!allowed(day)"
                :tabindex="day === current ? 0 : -1"
                @click="choose(day)"
              >
                <span :class="day === today ? 'border-b-2 border-current' : ''">{{ Number(day.slice(8)) }}</span>
                <span v-if="daysWithOrders.has(day)" class="absolute bottom-1 size-1.5 rounded-full bg-current" aria-hidden="true" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </SheetDialog>
</template>
