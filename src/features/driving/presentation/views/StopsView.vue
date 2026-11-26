<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { routeLink, STOPS_PER_ROUTE, stopItems, stopsOf } from '@core/pickList'
import AppIcon from '@/shared/AppIcon.vue'
import { useOrdersQuery, useSetStopOrder, useStopOrderQuery } from '../../data/queries'
import DaySwitch from '../components/DaySwitch.vue'
import ReorderList from '../components/ReorderList.vue'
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

const chosen = useStopOrderQuery(day)
const saving = useSetStopOrder(day)
const stops = computed(() => stopsOf(orders.data.value ?? [], chosen.data.value ?? []))
const open = computed(() => stops.value.filter((stop) => !stop.delivered))

/** Putting the stops in another order: the open ones only, the delivered ones out of the way. */
const reordering = ref(false)
const reorderItems = computed(() => open.value.map((stop) => ({ id: stop.location.id, name: stop.location.name, detail: stop.location.address[0] ?? stop.location.clientName })))

/** Directions in Google Maps through the next stops, in this order. */
const route = computed(() => routeLink(stops.value))
const inRoute = computed(() => Math.min(open.value.filter((stop) => stop.location.address.length > 0).length, STOPS_PER_ROUTE))
const left = computed(() => stops.value.filter((stop) => !stop.delivered).length)
/** The place last opened from here, kept in the address so going back shows it chosen. */
const here = useRoute()
const lastOpened = computed(() => (typeof here.query.stop === 'string' ? here.query.stop : undefined))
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

    <template v-else-if="reordering">
      <div class="mt-5 flex items-center justify-between gap-3">
        <p class="text-lg font-semibold">{{ t('drive.stops.reorderHint') }}</p>
        <button type="button" class="raised pressable min-h-12 shrink-0 rounded-lg bg-brand px-6 font-bold text-on-brand active:bg-brand-press" @click="reordering = false">
          {{ t('drive.stops.done') }}
        </button>
      </div>
      <p v-if="saving.isError.value" class="mt-3 flex items-center gap-2 rounded-lg bg-problem-tint px-4 py-3 font-semibold text-problem" role="alert">
        <AppIcon name="alert" :size="22" />{{ t('drive.stops.notSaved') }}
      </p>
      <ReorderList class="mt-3" :items="reorderItems" @reorder="saving.mutate" />
    </template>

    <template v-else>
      <p class="mt-5 text-lg font-semibold" role="status">{{ left === 0 ? t('drive.stops.allDone') : t('drive.stops.left', left) }}</p>
      <div v-if="open.length > 0" class="mt-3 grid grid-cols-2 gap-3">
        <a
          v-if="route"
          :href="route"
          target="_blank"
          rel="noopener"
          class="raised pressable flex min-h-14 flex-col items-center justify-center rounded-lg bg-brand px-2 text-center leading-tight font-bold text-on-brand active:bg-brand-press"
        >
          <span class="flex items-center gap-1.5"><AppIcon name="pin" :size="20" />{{ t('drive.stops.route') }}</span>
          <span class="text-sm font-semibold opacity-90">{{ t('drive.stops.routeNext', inRoute) }}</span>
        </a>
        <button
          v-if="open.length > 1"
          type="button"
          class="raised pressable flex min-h-14 items-center justify-center gap-1.5 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap"
          @click="reordering = true"
        >
          <AppIcon name="grip" :size="20" />{{ t('drive.stops.reorder') }}
        </button>
      </div>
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
