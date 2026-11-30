<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { stopCalls, stopItems, stopsOf } from '@core/pickList'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import BottomActionBar from '@/shared/BottomActionBar.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useDriveSessionQuery, useInvoiceOrders, useLinePhotos, useOrdersQuery, useSetLoaded, useStopOrderQuery } from '../../data/queries'
import CallButton from '../components/CallButton.vue'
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
const session = useDriveSessionQuery()
/** Each product's photo beside its line, unless the business turned them off. */
const photos = useLinePhotos()
const loading = useSetLoaded(day)
const invoicing = useInvoiceOrders(day)
useWakeLock()

const chosen = useStopOrderQuery(day)
const stops = computed(() => stopsOf(orders.data.value ?? [], chosen.data.value ?? []))
const open = computed(() => stops.value.find((stop) => stop.location.id === props.place && !stop.delivered))
const done = computed(() => stops.value.find((stop) => stop.location.id === props.place && stop.delivered))
const location = computed(() => (open.value ?? done.value)?.location)
const number = computed(() => stops.value.findIndex((stop) => stop.key === (open.value ?? done.value)?.key) + 1)
const missing = computed(() => (open.value ? stopItems(open.value).filter((item) => !item.loaded) : []))
const notLoaded = computed(() => missing.value.length)
/** The driver checked by eye: everything for this place is on the truck. */
const allOnTruck = () => loading.mutate({ items: missing.value.flatMap((item) => item.lineIds), loaded: true })

const mayInvoice = computed(() => session.data.value?.mayInvoice === true)
/** Orders here that can be invoiced now. */
const toInvoice = computed(() => (mayInvoice.value ? (open.value?.orders ?? []).filter((order) => order.status === 'sent' && !order.needsPrice) : []))
const invoice = (list: { reference: string; revision: number }[]) => invoicing.mutate(list.map(({ reference, revision }) => ({ reference, revision })))
// Back on the list, this place shows chosen.
const back = computed(() => ({ name: 'drive-stops', query: { ...dayQuery.value, stop: props.place } }))

const map = computed(() => {
  const address = location.value?.address.join(', ')
  return address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : undefined
})
/** Everyone the driver may call here, each number once, saying who they are. */
const people = computed(() => {
  const stop = open.value ?? done.value
  if (!stop) return []
  return stopCalls(stop).map((call) => ({
    ...call,
    detail: call.kind === 'sender' ? t('drive.call.sender', { reference: call.reference }) : call.kind === 'receives' ? t('drive.call.receives') : t('drive.call.orders'),
  }))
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
      <!-- The address (in the link color, with a pin) opens the map itself, and Call sits beside it: one row instead of two. -->
      <div class="mt-2 flex items-start gap-3">
        <address class="min-w-0 flex-1 text-lg not-italic [overflow-wrap:anywhere]">
          <a
            v-if="map"
            :href="map"
            target="_blank"
            rel="noopener"
            class="pressable -mx-1 flex min-h-11 items-start gap-1.5 rounded-lg px-1 py-1 text-secondary-text active:bg-tap"
            :aria-label="t('drive.stop.openMap', { address: location.address.join(', ') })"
          >
            <AppIcon name="pin" :size="22" class="mt-0.5 shrink-0" />
            <span><span v-for="part in location.address" :key="part" class="block">{{ part }}</span></span>
          </a>
          <span v-for="part in location.address" v-else :key="part" class="block">{{ part }}</span>
        </address>
        <div class="shrink-0"><CallButton :people="people" /></div>
      </div>
      <p v-if="open?.deliveryTime" class="mt-1 text-lg font-semibold"><DeliveryTimeText :time="open.deliveryTime" /></p>

      <template v-if="open">
        <div class="mt-5 rounded-lg px-4 py-3" :class="notLoaded > 0 ? 'bg-waiting-tint text-waiting' : 'bg-ok-tint text-ok'" role="status">
          <p class="flex items-center gap-2 text-lg font-semibold">
            <AppIcon :name="notLoaded > 0 ? 'alert' : 'check'" :size="24" />
            {{ notLoaded > 0 ? t('drive.stop.someNotLoaded', notLoaded) : t('drive.stop.allLoaded') }}
          </p>
          <!-- Nobody ticked them, but they are there: one tap says so, for every line of this place. -->
          <AsyncButton
            v-if="notLoaded > 0"
            class="raised pressable mt-2 min-h-12 w-full rounded-lg border border-key-edge bg-key font-semibold text-ink active:bg-tap disabled:opacity-60"
            :busy="loading.isPending.value"
            :label="t('drive.stop.markAllLoaded')"
            @click="allOnTruck"
          />
        </div>
        <p v-if="loading.isError.value" class="mt-3 flex items-center gap-2 rounded-lg bg-problem-tint px-4 py-3 font-semibold text-problem" role="alert">
          <AppIcon name="alert" :size="22" />{{ isNotAllowed(loading.error.value) ? t('common.notAllowed') : t('drive.load.notSaved') }}
        </p>

        <h3 class="quiet-label mt-6 px-1">{{ t('drive.stops.orders', open.orders.length) }}</h3>
        <div class="mt-3 space-y-4">
          <OrderAtStop
            v-for="order in open.orders"
            :key="order.reference"
            :order="order"
            :photos="photos"
            :sign="signTo(order.reference)"
            :paper="paperTo(order.reference)"
            :may-invoice="mayInvoice"
            :invoicing="invoicing.isPending.value"
            @invoice="invoice([order])"
          />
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

      <!-- Invoice all, under the thumb while the orders scroll past. -->
      <BottomActionBar v-if="toInvoice.length > 1" class="-mx-4 mt-6 px-4 pt-2.5">
        <template #notice>
          <p v-if="invoicing.isError.value" class="mb-2.5 flex items-center gap-2 rounded-lg bg-problem-tint px-4 py-3 font-semibold text-problem" role="alert">
            <AppIcon name="alert" :size="22" />{{ isNotAllowed(invoicing.error.value) ? t('common.notAllowed') : t('drive.stop.invoiceFailed') }}
          </p>
        </template>
        <AsyncButton
          class="raised pressable min-h-14 w-full rounded-lg bg-brand text-lg font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
          :busy="invoicing.isPending.value"
          :label="t('drive.stop.invoiceAll', { n: toInvoice.length })"
          :busy-label="t('drive.stop.invoicing')"
          @click="invoice(toInvoice)"
        />
      </BottomActionBar>
    </template>
  </DriveFrame>
</template>
