<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { EventChannel, OrderEvent, PersonChannel, PersonEvent } from '@core/events'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { eventMarks, useEventWords } from '@/shared/eventWords'
import { useRegion } from '@/shared/region'
import { useAlertDevicesQuery, useDeviceAlertsQuery, useMyEventsQuery, useSetDeviceAlerts, useSetMyEvent } from '../../data/queries'
import DeviceAlertsSwitch from '../components/DeviceAlertsSwitch.vue'
import SmsChoices from './SmsChoices.vue'

/**
 * The person's own notifications (owner, 2026-12-07): each event they may hear of, as the order
 * history shows it, with the ways the business tells it as chips. In-app and Email are on for what
 * goes to them until they turn one off; Texts, WhatsApp and Alerts wait for them to turn one on.
 * A way the app cannot send on yet is not shown. Reset goes back to the business's answer. Above
 * them, app alerts on this device; with alerts on no device at all, the Alerts chips are dimmed.
 */
const { t } = useI18n()
const words = useEventWords()
const mine = useMyEventsQuery()
const setMine = useSetMyEvent()
const { region, retry } = useRegion(mine)
const alerts = useDeviceAlertsQuery()
const setAlerts = useSetDeviceAlerts()
const alertDevices = useAlertDevicesQuery()
const noAlertDevice = computed(() => alertDevices.data.value === 0)
const alertsHint = computed(() => {
  if (alertDevices.data.value === undefined) return undefined
  if (alertDevices.data.value === 0) return t('notifications.alerts.noDevice')
  return alerts.data.value !== 'on' ? t('notifications.alerts.otherDevices') : undefined
})

/** Each event with the ways it may reach the person that the app sends on. */
const events = computed(() => {
  const sendable = mine.data.value?.sendable ?? []
  return (mine.data.value?.events ?? [])
    .map((row) => ({ ...row, chips: row.channels.filter((item) => item.allowed && sendable.includes(item.channel)) }))
    .filter((row) => row.chips.length > 0)
})
const offersAlerts = computed(() => events.value.some((row) => row.chips.some((chip) => chip.channel === 'push')))

/** The event whose choice could not be saved, said beside it. */
const failed = ref<OrderEvent>()
const asleep = (chip: PersonChannel) => chip.channel === 'push' && noAlertDevice.value
function set(event: OrderEvent, channel: EventChannel, on: boolean | null) {
  failed.value = undefined
  setMine.mutate({ event, channel, on }, { onError: () => (failed.value = event) })
}
function flip(row: PersonEvent, chip: PersonChannel) {
  if (asleep(chip)) return
  set(row.event, chip.channel, !chip.on)
}
const reset = (row: PersonEvent) => row.channels.filter((chip) => chip.own !== undefined).forEach((chip) => set(row.event, chip.channel, null))
</script>

<template>
  <fieldset v-if="region.state !== 'loaded' || events.length > 0">
    <legend class="quiet-label">{{ t('notifications.choices.title') }}</legend>
    <AsyncRegion :region="region" shape="rows" :count="3" @retry="retry">
      <p class="mt-2 text-sm text-muted">{{ t('events.mine.hint') }}</p>
      <DeviceAlertsSwitch v-if="offersAlerts && alerts.data.value" class="mt-2" :state="alerts.data.value" :busy="setAlerts.isPending.value" :failed="setAlerts.isError.value" @set="setAlerts.mutate($event)" />
      <p v-if="offersAlerts && alertsHint" class="text-sm text-muted">{{ alertsHint }}</p>
      <ul class="mt-2 divide-y divide-line">
        <li v-for="row in events" :key="row.event" class="py-3">
          <div class="flex items-center gap-3">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-lg hc:outline-1 hc:outline-current" :class="eventMarks[row.event].tone" aria-hidden="true">
              <AppIcon :name="eventMarks[row.event].icon" :size="16" />
            </span>
            <span class="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{{ words.name(row.event) }}</span>
            <button v-if="row.channels.some((chip) => chip.own !== undefined)" type="button" class="pressable min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-secondary-text active:bg-tap" @click="reset(row)">
              {{ t('events.reset') }}
            </button>
          </div>
          <div class="mt-2 flex flex-wrap gap-2 pl-10" role="group" :aria-label="words.name(row.event)">
            <button
              v-for="chip in row.chips"
              :key="chip.channel"
              type="button"
              class="pressable min-h-11 min-w-14 rounded-lg px-3 text-sm font-semibold"
              :class="[chip.on ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key text-muted active:bg-tap', asleep(chip) ? 'opacity-40' : '']"
              :aria-pressed="chip.on"
              :aria-disabled="asleep(chip) || undefined"
              :aria-label="`${words.name(row.event)}: ${words.column(chip.channel)}`"
              @click="flip(row, chip)"
            >
              {{ words.column(chip.channel) }}
            </button>
          </div>
          <p v-if="failed === row.event" class="mt-1 pl-10 text-sm font-semibold text-problem" role="alert">{{ t('notifications.choices.failed') }}</p>
        </li>
      </ul>
    </AsyncRegion>
  </fieldset>
  <SmsChoices />
</template>
