<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { EventChannel, OrderEvent, PersonChannel, PersonEvent } from '@core/events'
import { offeredChannels } from '@core/notifications'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { eventMarks, useEventWords } from '@/shared/eventWords'
import { useRegion } from '@/shared/region'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import { useAlertDevicesQuery, useDeviceAlertsQuery, useMyEventsQuery, useSetDeviceAlerts, useSetMyEvent, useSetMyOthersOrders } from '../../data/queries'
import DeviceAlertsSwitch from '../components/DeviceAlertsSwitch.vue'
import SmsChoices from './SmsChoices.vue'

/**
 * The person's own notifications (owner, 2026-12-07): each event they may hear of, as the order
 * history shows it, with the ways the business tells it as chips. In-app and Email are on for what
 * goes to them until they turn one off; Texts, WhatsApp and Alerts wait for them to turn one on.
 * Every way is shown: one that cannot reach them (the app does not send on it yet, the business has
 * it off, or does not send this event on it) is faint and says why when tapped (owner, 2026-12-08).
 * Reset goes back to the business's answer. Above them, app alerts on this device; with alerts on
 * no device at all, the Alerts chips are dimmed. A customer's ways cover the orders they are told
 * of: all at a location that tells everyone there, their own where it tells whoever ordered. There,
 * "Orders others place" adds their colleagues' orders on the same ways (owner, 2026-12-08).
 */
const { t } = useI18n()
const words = useEventWords()
const mine = useMyEventsQuery()
const setMine = useSetMyEvent()
const setOthers = useSetMyOthersOrders()
const others = computed(() => mine.data.value?.othersOrders)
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

/** Why a way cannot reach the person: the app does not send on it yet, the business has it off, or not for this event. */
type Closed = 'soon' | 'off' | 'event'
const closedOf = (chip: PersonChannel, soon: readonly EventChannel[] = []): Closed | undefined => {
  if (!offeredChannels.includes(chip.channel) || soon.includes(chip.channel)) return 'soon'
  if (!(mine.data.value?.sendable ?? []).includes(chip.channel)) return 'off'
  return chip.allowed ? undefined : 'event'
}
/** Each event with every way, each saying whether it can reach the person. */
const events = computed(() => (mine.data.value?.events ?? []).map((row) => ({ ...row, chips: row.channels.map((chip) => ({ ...chip, closed: closedOf(chip, row.soon) })) })))
const offersAlerts = computed(() => events.value.some((row) => row.chips.some((chip) => chip.channel === 'push' && !chip.closed)))

/** The event whose choice could not be saved, or whose faint way was tapped, said beside it. */
const failed = ref<OrderEvent>()
const why = ref<{ event: OrderEvent; text: string }>()
const asleep = (chip: PersonChannel) => chip.channel === 'push' && noAlertDevice.value
function set(event: OrderEvent, channel: EventChannel, on: boolean | null) {
  failed.value = undefined
  why.value = undefined
  setMine.mutate({ event, channel, on }, { onError: () => (failed.value = event) })
}
function reason(closed: Closed, channel: EventChannel): string {
  const name = words.column(channel)
  if (closed === 'soon') return t('events.closed.soon', { channel: name })
  if (closed === 'off') return t('events.closed.off', { channel: name })
  return t('events.closed.event', { channel: name })
}
function flip(row: PersonEvent, chip: PersonChannel & { closed?: Closed }) {
  if (chip.closed) {
    failed.value = undefined
    why.value = { event: row.event, text: reason(chip.closed, chip.channel) }
    return
  }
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
      <template v-if="others">
        <ToggleSwitch
          class="mt-2"
          :label="t('notifications.choices.others.title')"
          :hint="others.on ? t('notifications.choices.others.on') : t('notifications.choices.others.off')"
          :on="others.on"
          :disabled="setOthers.isPending.value"
          flush
          @flip="setOthers.mutate(!others.on)"
        />
        <p v-if="setOthers.isError.value" class="text-sm font-semibold text-problem" role="alert">{{ t('notifications.choices.failed') }}</p>
      </template>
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
              :class="chip.closed ? 'border border-dashed border-line bg-ground text-faint' : [chip.on ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key text-muted active:bg-tap', asleep(chip) ? 'opacity-40' : '']"
              :aria-pressed="!chip.closed && chip.on"
              :aria-disabled="Boolean(chip.closed) || asleep(chip) || undefined"
              :aria-label="`${words.name(row.event)}: ${words.column(chip.channel)}`"
              @click="flip(row, chip)"
            >
              {{ words.column(chip.channel) }}
            </button>
          </div>
          <p v-if="failed === row.event" class="mt-1 pl-10 text-sm font-semibold text-problem" role="alert">{{ t('notifications.choices.failed') }}</p>
          <p v-else-if="why?.event === row.event" class="mt-1 pl-10 text-sm text-muted" role="status">{{ why.text }}</p>
        </li>
      </ul>
    </AsyncRegion>
  </fieldset>
  <SmsChoices />
</template>
