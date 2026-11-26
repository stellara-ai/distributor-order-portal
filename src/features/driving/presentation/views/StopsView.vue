<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { stopItems, stopsOf } from '@core/pickList'
import { useOrdersQuery } from '../../data/queries'
import DaySwitch from '../components/DaySwitch.vue'
import StopCard from '../components/StopCard.vue'
import DriveFrame from './DriveFrame.vue'
import { useDriveDay } from './useDriveDay'

/**
 * The day's stops in the order they are driven, numbered: one per place, however many orders it
 * sent. The next one stands out; what a place already received comes after, saying when.
 */
const { t, locale } = useI18n()
const { days, day, choose, dayQuery } = useDriveDay()
const orders = useOrdersQuery(day)

const stops = computed(() => stopsOf(orders.data.value ?? []))
const left = computed(() => stops.value.filter((stop) => !stop.delivered).length)
/** The place last opened from here, kept in the address so going back shows it chosen. */
const route = useRoute()
const lastOpened = computed(() => (typeof route.query.stop === 'string' ? route.query.stop : undefined))
// Back on the list, the place last opened is brought into view.
watch(
  () => (orders.isPending.value ? undefined : lastOpened.value),
  async (place) => {
    if (!place) return
    await nextTick()
    document.querySelector(`[data-place="${CSS.escape(place)}"]`)?.scrollIntoView({ block: 'center' })
  },
  { immediate: true },
)
const clock = computed(() => new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit' }))
</script>

<template>
  <DriveFrame :title="t('drive.stops.title')">
    <DaySwitch v-if="days.data.value" :days="days.data.value.days" :today="days.data.value.today" :chosen="day" @choose="choose" />

    <p v-if="orders.isPending.value || days.isPending.value" class="mt-8 text-center text-muted" role="status">{{ t('drive.loading') }}</p>
    <div v-else-if="orders.isError.value || days.isError.value" class="mt-8 text-center" role="alert">
      <p class="font-semibold">{{ t('drive.loadFailed') }}</p>
      <button type="button" class="raised pressable mt-3 min-h-12 rounded-lg border border-key-edge bg-key px-6 font-semibold active:bg-tap" @click="orders.refetch()">
        {{ t('drive.retry') }}
      </button>
    </div>
    <p v-else-if="stops.length === 0" class="mt-10 text-center text-lg text-muted">{{ t('drive.stops.nothing') }}</p>

    <template v-else>
      <p class="mt-5 text-lg font-semibold" role="status">{{ left === 0 ? t('drive.stops.allDone') : t('drive.stops.left', left) }}</p>
      <ol class="mt-3 space-y-3">
        <li v-for="(stop, index) in stops" :key="stop.key" :data-place="stop.location.id">
          <StopCard
            :to="{ name: 'drive-stop', params: { place: stop.location.id }, query: dayQuery }"
            :number="index + 1"
            :name="stop.location.name"
            :client-name="stop.location.clientName"
            :street="stop.location.address[0]"
            :time="stop.delivered ? undefined : stop.deliveryTime"
            :products="stopItems(stop).length"
            :orders="stop.orders.length"
            :no-invoice="stop.delivered ? 0 : stop.orders.filter((order) => !order.invoiced).length"
            :delivered="stop.delivered"
            :next="index === 0 && !stop.delivered"
            :chosen="lastOpened === stop.location.id && (!stop.delivered || !stops.some((other) => other.location.id === stop.location.id && !other.delivered))"
            :delivered-at="stop.deliveredAt && clock.format(new Date(stop.deliveredAt))"
          />
        </li>
      </ol>
    </template>
  </DriveFrame>
</template>
