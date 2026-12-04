<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import { useAlertDevicesQuery, useChoicesQuery, useDeviceAlertsQuery, useSetChoice, useSetDeviceAlerts } from '../../data/queries'
import DeviceAlertsSwitch from '../components/DeviceAlertsSwitch.vue'
import type { NotificationChoice } from '../../model'
import SmsChoices from './SmsChoices.vue'

/**
 * Which events reach the person, and how: one row per event, one switch per channel the app can
 * send on and the office offers them. The bell always lists every event, so it has no switches,
 * only a line saying so. Above them, app alerts on this device; with alerts on no device at all,
 * the Alerts switches are dimmed and do nothing, since no alert would reach the person.
 * Nothing to choose, nothing shown.
 */
const { t } = useI18n()
const choices = useChoicesQuery()
const setChoice = useSetChoice()
const { region, retry } = useRegion(choices)
const alerts = useDeviceAlertsQuery()
const setAlerts = useSetDeviceAlerts()
const alertDevices = useAlertDevicesQuery()
/** No device anywhere has alerts on: the Alerts switches would reach nothing. */
const noAlertDevice = computed(() => alertDevices.data.value === 0)
const alertsHint = computed(() => {
  if (alertDevices.data.value === undefined) return undefined
  if (alertDevices.data.value === 0) return t('notifications.alerts.noDevice')
  return alerts.data.value !== 'on' ? t('notifications.alerts.otherDevices') : undefined
})
/** Alerts are a channel the person has: the switch shows only where they could get them. */
const offersAlerts = computed(() => (choices.data.value ?? []).some((choice) => choice.channel === 'push'))

/** The switch that could not be saved, to say so beside it. */
const failed = ref<string>()
const keyOf = (choice: Pick<NotificationChoice, 'event' | 'channel'>) => `${choice.event}:${choice.channel}`

const events = computed(() => {
  const rows = new Map<string, NotificationChoice[]>()
  for (const choice of (choices.data.value ?? []).filter((row) => row.channel !== 'in_app' && eventLabels[row.event] && channelLabels[row.channel])) rows.set(choice.event, [...(rows.get(choice.event) ?? []), choice])
  return [...rows.entries()].map(([event, switches]) => ({ event, switches }))
})
/** A driver hears only of orders for today and tomorrow, and the screen says so. */
const forDriver = computed(() => (choices.data.value ?? []).some((choice) => choice.event.startsWith('driver_')))

const eventLabels: Record<string, () => string> = {
  order_new: () => t('notifications.choices.events.order_new'),
  order_changed_by_chef: () => t('notifications.choices.events.order_changed_by_chef'),
  cancel_requested: () => t('notifications.choices.events.cancel_requested'),
  order_not_invoiced: () => t('notifications.choices.events.order_not_invoiced'),
  delivery_signed: () => t('notifications.choices.events.delivery_signed'),
  invoice_issued: () => t('notifications.choices.events.invoice_issued'),
  order_confirmed: () => t('notifications.choices.events.order_confirmed'),
  order_changed_by_office: () => t('notifications.choices.events.order_changed_by_office'),
  delivery_moved: () => t('notifications.choices.events.delivery_moved'),
  order_delivered: () => t('notifications.choices.events.order_delivered'),
  cancel_answered: () => t('notifications.choices.events.cancel_answered'),
  invoice_corrected: () => t('notifications.choices.events.invoice_corrected'),
  order_canceled_by_office: () => t('notifications.choices.events.order_canceled_by_office'),
  order_reminder: () => t('notifications.choices.events.order_reminder'),
  favorite_ready: () => t('notifications.choices.events.favorite_ready'),
  signed_for_you: () => t('notifications.choices.events.signed_for_you'),
  driver_order_new: () => t('notifications.choices.events.driver_order_new'),
  driver_order_changed: () => t('notifications.choices.events.driver_order_changed'),
  driver_order_canceled: () => t('notifications.choices.events.driver_order_canceled'),
  driver_delivery_moved: () => t('notifications.choices.events.driver_delivery_moved'),
}
const channelLabels: Record<string, () => string> = {
  email: () => t('notifications.choices.channels.email'),
  push: () => t('notifications.choices.channels.push'),
  sms: () => t('notifications.choices.channels.sms'),
  whatsapp: () => t('notifications.choices.channels.whatsapp'),
}
/** An event or channel this screen has no words for yet is not shown, never named by its code. */
const eventLabel = (event: string) => eventLabels[event]?.() ?? ''
const channelLabel = (channel: string) => channelLabels[channel]?.() ?? ''

const asleep = (choice: NotificationChoice) => choice.channel === 'push' && noAlertDevice.value

function flip(choice: NotificationChoice) {
  if (choice.locked || asleep(choice)) return
  failed.value = undefined
  setChoice.mutate({ event: choice.event, channel: choice.channel, enabled: !choice.on }, { onError: () => (failed.value = keyOf(choice)) })
}
</script>

<template>
  <fieldset v-if="region.state !== 'loaded' || events.length > 0">
    <legend class="quiet-label">{{ t('notifications.choices.title') }}</legend>
    <AsyncRegion :region="region" shape="rows" :count="3" @retry="retry">
      <p class="mt-2 text-sm text-muted">{{ t('notifications.choices.bell') }}</p>
      <DeviceAlertsSwitch v-if="offersAlerts && alerts.data.value" class="mt-2" :state="alerts.data.value" :busy="setAlerts.isPending.value" :failed="setAlerts.isError.value" @set="setAlerts.mutate($event)" />
      <p v-if="offersAlerts && alertsHint" class="text-sm text-muted">{{ alertsHint }}</p>
      <ul class="mt-2 divide-y divide-line">
        <li v-for="{ event, switches } in events" :key="event" class="py-2">
          <div class="flex items-center gap-3">
            <span class="min-w-0 flex-1 leading-tight">{{ eventLabel(event) }}</span>
            <button
              v-for="choice in switches"
              :key="choice.channel"
              type="button"
              class="flex min-h-11 min-w-18 shrink-0 items-center justify-center rounded-lg px-2.5 text-sm font-semibold"
              :class="[choice.locked ? 'border border-brand-edge bg-chosen text-brand-text' : choice.on ? 'pressable bg-brand text-on-brand' : 'pressable border border-key-edge bg-key text-muted active:bg-tap', asleep(choice) ? 'opacity-40' : '']"
              :aria-pressed="choice.on"
              :aria-disabled="choice.locked || asleep(choice) || undefined"
              :aria-label="`${eventLabel(event)}: ${channelLabel(choice.channel)}`"
              @click="flip(choice)"
            >
              {{ channelLabel(choice.channel) }}
            </button>
          </div>
          <p v-if="failed && switches.some((choice) => keyOf(choice) === failed)" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ t('notifications.choices.failed') }}</p>
        </li>
      </ul>
      <p v-if="forDriver" class="mt-2 text-sm text-muted">{{ t('notifications.choices.driverHint') }}</p>
    </AsyncRegion>
  </fieldset>
  <SmsChoices />
</template>
