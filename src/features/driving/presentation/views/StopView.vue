<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { stopsInOrder } from '@core/pickList'
import AppIcon from '@/shared/AppIcon.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { useStopsQuery } from '../../data/queries'
import DriveFrame from './DriveFrame.vue'
import { useDriveDay } from './useDriveDay'
import { useWakeLock } from './useWakeLock'

/**
 * One stop: where it is (with the map and a call a tap away), what to hand over, and the one
 * thing to do next, under the thumb: hand the phone over to sign. The screen stays on while it
 * is open. An order without its invoice yet says so instead.
 */
const props = defineProps<{ reference: string }>()

const { t, locale } = useI18n()
const format = useFormat()
const router = useRouter()
const { day, dayQuery } = useDriveDay()
const stops = useStopsQuery(day)
useWakeLock()

const lang = computed(() => locale.value as AppLocale)
const ordered = computed(() => stopsInOrder(stops.data.value ?? []))
const stop = computed(() => ordered.value.find((item) => item.reference === props.reference))
const number = computed(() => ordered.value.findIndex((item) => item.reference === props.reference) + 1)
const lines = computed(() => stop.value?.lines.filter((line) => line.quantity > 0) ?? [])
const back = computed(() => ({ name: 'drive-stops', query: dayQuery.value }))

const map = computed(() => {
  const address = stop.value?.location.address.join(', ')
  return address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : undefined
})
const deliveredAt = computed(() =>
  stop.value?.deliveredAt ? new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit' }).format(new Date(stop.value.deliveredAt)) : undefined,
)
// Signing needs the business's own sign-in; the prototype has none.
const canSign = computed(() => router.hasRoute('drive-sign'))
</script>

<template>
  <DriveFrame :title="stop ? t('drive.stops.number', { number }) : t('drive.stops.title')" :back="back">
    <p v-if="stops.isPending.value" class="mt-8 text-center text-muted" role="status">{{ t('drive.loading') }}</p>
    <div v-else-if="stops.isError.value" class="mt-8 text-center" role="alert">
      <p class="font-semibold">{{ t('drive.loadFailed') }}</p>
      <button type="button" class="raised pressable mt-3 min-h-12 rounded-lg border border-key-edge bg-key px-6 font-semibold active:bg-tap" @click="stops.refetch()">
        {{ t('drive.retry') }}
      </button>
    </div>
    <p v-else-if="!stop" class="mt-10 text-center text-lg text-muted">{{ t('drive.stop.gone') }}</p>

    <template v-else>
      <h2 class="text-2xl leading-tight font-bold [overflow-wrap:anywhere]">{{ stop.location.name }}</h2>
      <p class="text-muted [overflow-wrap:anywhere]">{{ stop.location.clientName }}</p>
      <address class="mt-2 text-lg not-italic [overflow-wrap:anywhere]">
        <span v-for="part in stop.location.address" :key="part" class="block">{{ part }}</span>
      </address>
      <p v-if="stop.deliveryTime" class="mt-1 text-lg font-semibold"><DeliveryTimeText :time="stop.deliveryTime" /></p>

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
          v-if="stop.location.phone"
          :href="`tel:${stop.location.phone}`"
          class="raised pressable flex min-h-14 items-center justify-center gap-2 rounded-lg border border-key-edge bg-key text-lg font-semibold active:bg-tap"
        >
          <AppIcon name="phone" :size="24" />{{ t('drive.stop.call') }}
        </a>
      </div>

      <h3 class="quiet-label mt-6 px-1">{{ t('drive.stops.products', lines.length) }}</h3>
      <ul class="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-chosen">
        <li v-for="line in lines" :key="line.id" class="flex items-center gap-3 px-3 py-3">
          <span class="tabular min-w-14 shrink-0 text-right text-[1.75rem] leading-none font-bold">{{ format.quantity(line.quantity) }}</span>
          <span class="min-w-0 flex-1">
            <span class="block text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{{ line.name[lang] }}</span>
            <span class="block text-muted">{{ line.productId === undefined ? t('drive.load.special') : line.unit?.[lang] }}</span>
          </span>
        </li>
      </ul>

      <div class="sticky bottom-0 -mx-4 mt-6 border-t border-line bg-ground px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
        <p v-if="stop.status === 'delivered'" class="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-ok-tint text-lg font-semibold text-ok" role="status">
          <AppIcon name="check" :size="24" />{{ t('drive.stops.delivered', { time: deliveredAt ?? '' }) }}
        </p>
        <template v-else-if="stop.invoiced && canSign">
          <RouterLink
            :to="{ name: 'drive-sign', params: { reference: stop.reference }, query: dayQuery }"
            class="raised pressable flex min-h-14 w-full items-center justify-center rounded-lg bg-brand text-lg font-bold text-on-brand active:bg-brand-press"
          >
            {{ t('drive.stop.sign') }}
          </RouterLink>
          <RouterLink
            :to="{ name: 'drive-deliver', params: { reference: stop.reference }, query: dayQuery }"
            class="pressable mt-2 flex min-h-12 w-full items-center justify-center rounded-lg font-semibold text-brand-text underline underline-offset-4 active:bg-tap"
          >
            {{ t('drive.stop.paper') }}
          </RouterLink>
        </template>
        <p v-else-if="!stop.invoiced" class="flex items-start gap-2 rounded-lg bg-waiting-tint px-4 py-3 font-semibold text-waiting" role="status">
          <AppIcon name="clock" :size="22" />{{ t('drive.stop.noInvoice') }}
        </p>
      </div>
    </template>
  </DriveFrame>
</template>
