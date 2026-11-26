<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { stopsInOrder } from '@core/pickList'
import { useStopsQuery } from '../../data/queries'
import type { DriveStop } from '../../model'
import DaySwitch from '../components/DaySwitch.vue'
import StopCard from '../components/StopCard.vue'
import DriveFrame from './DriveFrame.vue'
import { useDriveDay } from './useDriveDay'

/**
 * The day's stops in the order they are driven, numbered. The next one to deliver stands out;
 * the delivered ones say when. Tap a stop to open it.
 */
const { t, locale } = useI18n()
const { days, day, choose, dayQuery } = useDriveDay()
const stops = useStopsQuery(day)

const ordered = computed(() => stopsInOrder(stops.data.value ?? []))
const next = computed(() => ordered.value.find((stop) => stop.status !== 'delivered')?.reference)
const left = computed(() => ordered.value.filter((stop) => stop.status !== 'delivered').length)

function state(stop: DriveStop): 'todo' | 'waiting' | 'delivered' {
  if (stop.status === 'delivered') return 'delivered'
  return stop.invoiced ? 'todo' : 'waiting'
}

const clock = computed(() => new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit' }))
</script>

<template>
  <DriveFrame :title="t('drive.stops.title')">
    <DaySwitch v-if="days.data.value" :days="days.data.value.days" :today="days.data.value.today" :chosen="day" @choose="choose" />

    <p v-if="stops.isPending.value || days.isPending.value" class="mt-8 text-center text-muted" role="status">{{ t('drive.loading') }}</p>
    <div v-else-if="stops.isError.value || days.isError.value" class="mt-8 text-center" role="alert">
      <p class="font-semibold">{{ t('drive.loadFailed') }}</p>
      <button type="button" class="raised pressable mt-3 min-h-12 rounded-lg border border-key-edge bg-key px-6 font-semibold active:bg-tap" @click="stops.refetch()">
        {{ t('drive.retry') }}
      </button>
    </div>
    <p v-else-if="ordered.length === 0" class="mt-10 text-center text-lg text-muted">{{ t('drive.stops.nothing') }}</p>

    <template v-else>
      <p class="mt-5 text-lg font-semibold" role="status">{{ left === 0 ? t('drive.stops.allDone') : t('drive.stops.left', left) }}</p>
      <ol class="mt-3 space-y-3">
        <li v-for="(stop, index) in ordered" :key="stop.reference">
          <StopCard
            :to="{ name: 'drive-stop', params: { reference: stop.reference }, query: dayQuery }"
            :number="index + 1"
            :name="stop.location.name"
            :client-name="stop.location.clientName"
            :street="stop.location.address[0]"
            :time="stop.deliveryTime"
            :products="stop.lines.filter((line) => line.quantity > 0).length"
            :state="state(stop)"
            :next="stop.reference === next"
            :delivered-at="stop.deliveredAt && clock.format(new Date(stop.deliveredAt))"
          />
        </li>
      </ol>
    </template>
  </DriveFrame>
</template>
