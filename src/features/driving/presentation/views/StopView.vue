<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { stopItems, stopsOf } from '@core/pickList'
import AppIcon from '@/shared/AppIcon.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useOrdersQuery } from '../../data/queries'
import OrderAtStop from '../components/OrderAtStop.vue'
import DriveFrame from './DriveFrame.vue'
import { useDriveDay } from './useDriveDay'
import { useWakeLock } from './useWakeLock'

/**
 * One place: where it is (with the map and a call a tap away), whether everything for it is on
 * the truck, then each of its orders on its own, with its own signature. What the place already
 * received today follows. The screen stays on while it is open.
 */
const props = defineProps<{ place: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const { day, dayQuery } = useDriveDay()
const orders = useOrdersQuery(day)
useWakeLock()

const stops = computed(() => stopsOf(orders.data.value ?? []))
const open = computed(() => stops.value.find((stop) => stop.location.id === props.place && !stop.delivered))
const done = computed(() => stops.value.find((stop) => stop.location.id === props.place && stop.delivered))
const location = computed(() => (open.value ?? done.value)?.location)
const number = computed(() => stops.value.findIndex((stop) => stop.key === (open.value ?? done.value)?.key) + 1)
const notLoaded = computed(() => (open.value ? stopItems(open.value).filter((item) => !item.loaded).length : 0))
const back = computed(() => ({ name: 'drive-stops', query: dayQuery.value }))

const map = computed(() => {
  const address = location.value?.address.join(', ')
  return address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : undefined
})
const clock = computed(() => new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit' }))

// Signing needs the business's own sign-in; the prototype has none.
const canSign = computed(() => router.hasRoute('drive-sign'))
const signTo = (reference: string) => (canSign.value ? { name: 'drive-sign', params: { place: props.place, reference }, query: dayQuery.value } : undefined)
const paperTo = (reference: string) => (canSign.value ? { name: 'drive-deliver', params: { place: props.place, reference }, query: dayQuery.value } : undefined)
</script>

<template>
  <DriveFrame :title="location ? t('drive.stops.number', { number }) : t('drive.stops.title')" :back="back">
    <p v-if="orders.isPending.value" class="mt-8 text-center text-muted" role="status">{{ t('drive.loading') }}</p>
    <div v-else-if="orders.isError.value" class="mt-8 text-center" role="alert">
      <p class="font-semibold">{{ t('drive.loadFailed') }}</p>
      <button type="button" class="raised pressable mt-3 min-h-12 rounded-lg border border-key-edge bg-key px-6 font-semibold active:bg-tap" @click="orders.refetch()">
        {{ t('drive.retry') }}
      </button>
    </div>
    <p v-else-if="!location" class="mt-10 text-center text-lg text-muted">{{ t('drive.stop.gone') }}</p>

    <template v-else>
      <h2 class="text-2xl leading-tight font-bold [overflow-wrap:anywhere]">{{ location.name }}</h2>
      <p class="text-muted [overflow-wrap:anywhere]">{{ location.clientName }}</p>
      <address class="mt-2 text-lg not-italic [overflow-wrap:anywhere]">
        <span v-for="part in location.address" :key="part" class="block">{{ part }}</span>
      </address>
      <p v-if="open?.deliveryTime" class="mt-1 text-lg font-semibold"><DeliveryTimeText :time="open.deliveryTime" /></p>

      <div class="mt-4 grid grid-cols-2 gap-3">
        <a
          v-if="map"
          :href="map"
          target="_blank"
          rel="noopener"
          class="raised pressable flex min-h-14 items-center justify-center gap-2 rounded-lg border border-key-edge bg-key text-lg font-semibold active:bg-tap"
        >
          <AppIcon name="pin" :size="24" />{{ t('drive.stop.map') }}
        </a>
        <a
          v-if="location.phone"
          :href="`tel:${location.phone}`"
          class="raised pressable flex min-h-14 items-center justify-center gap-2 rounded-lg border border-key-edge bg-key text-lg font-semibold active:bg-tap"
        >
          <AppIcon name="phone" :size="24" />{{ t('drive.stop.call') }}
        </a>
      </div>

      <template v-if="open">
        <p
          class="mt-5 flex items-center gap-2 rounded-lg px-4 py-3 text-lg font-semibold"
          :class="notLoaded > 0 ? 'bg-waiting-tint text-waiting' : 'bg-ok-tint text-ok'"
          role="status"
        >
          <AppIcon :name="notLoaded > 0 ? 'alert' : 'check'" :size="24" />
          {{ notLoaded > 0 ? t('drive.stop.someNotLoaded', notLoaded) : t('drive.stop.allLoaded') }}
        </p>
        <h3 class="quiet-label mt-6 px-1">{{ t('drive.stops.orders', open.orders.length) }}</h3>
        <div class="mt-2 space-y-4">
          <OrderAtStop v-for="order in open.orders" :key="order.reference" :order="order" :sign="signTo(order.reference)" :paper="paperTo(order.reference)" />
        </div>
      </template>

      <section v-if="done" class="mt-8">
        <h3 class="quiet-label px-1">{{ t('drive.stop.deliveredToday') }}</h3>
        <ul class="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-well">
          <li v-for="order in done.orders" :key="order.reference" class="flex items-center gap-3 px-4 py-3">
            <AppIcon name="check" class="text-ok" />
            <span class="min-w-0 flex-1 font-semibold">{{ t('drive.stop.order', { reference: order.reference }) }}</span>
            <span v-if="order.deliveredAt" class="text-muted">{{ clock.format(new Date(order.deliveredAt)) }}</span>
          </li>
        </ul>
      </section>
    </template>
  </DriveFrame>
</template>
