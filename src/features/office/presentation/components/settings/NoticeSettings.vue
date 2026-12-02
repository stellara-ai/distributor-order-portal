<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { offeredChannels } from '@core/notifications'
import { audienceRoles, type SettingKey, type SwitchableChannel, switchableChannels } from '@core/settings'
import AppIcon from '@/shared/AppIcon.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import type { SettingEdit } from '../../../model/settings'

/**
 * Which channels the business tells people on, and whom each reaches: the office, customers,
 * drivers. In-app is always on. Texts and WhatsApp cost the business per message. A channel the
 * app cannot send on yet says so; its switch is kept for when it can.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const names: Record<SwitchableChannel, () => string> = {
  email: () => t('businessSettings.notices.email'),
  push: () => t('businessSettings.notices.push'),
  sms: () => t('businessSettings.notices.sms'),
  whatsapp: () => t('businessSettings.notices.whatsapp'),
}
const who: Record<(typeof audienceRoles)[number], () => string> = {
  admin: () => t('businessSettings.notices.admin'),
  client: () => t('businessSettings.notices.client'),
  driver: () => t('businessSettings.notices.driver'),
}

const isOn = (channel: SwitchableChannel) => props.get(`channels.${channel}`) === true
const reaches = (channel: SwitchableChannel) => {
  const list = props.get(`channels.${channel}.audiences`)
  return Array.isArray(list) ? (list as string[]) : []
}

function hint(channel: SwitchableChannel): string | undefined {
  const paid = channel === 'sms' || channel === 'whatsapp'
  const sending = offeredChannels.includes(channel)
  if (paid) return sending ? t('businessSettings.notices.paid') : t('businessSettings.notices.paidSoon')
  return sending ? undefined : t('businessSettings.notices.soon')
}

function flip(channel: SwitchableChannel) {
  emit('save', [{ key: `channels.${channel}`, value: !isOn(channel) }])
}

/** Taking away the last one turns the channel off instead, so it never reaches no one while on. */
function toggle(channel: SwitchableChannel, role: (typeof audienceRoles)[number]) {
  const now = reaches(channel)
  if (now.includes(role) && now.length === 1) return flip(channel)
  const next = now.includes(role) ? now.filter((item) => item !== role) : audienceRoles.filter((item) => item === role || now.includes(item))
  emit('save', [{ key: `channels.${channel}.audiences`, value: next }])
}

const errorOf = (channel: SwitchableChannel) => props.errors[`channels.${channel}`] ?? props.errors[`channels.${channel}.audiences`]
const savedHere = (channel: SwitchableChannel) => props.saved === `channels.${channel}` || props.saved === `channels.${channel}.audiences`
</script>

<template>
  <div class="divide-y divide-edge">
    <p class="px-4 py-3 text-sm text-muted">{{ t('businessSettings.notices.inApp') }}</p>
    <div v-for="channel in switchableChannels" :key="channel" class="px-1 py-1">
      <ToggleSwitch :label="names[channel]()" :hint="hint(channel)" :on="isOn(channel)" @flip="flip(channel)" />
      <div v-if="isOn(channel)" class="px-3 pb-3">
        <p :id="`reach-${channel}`" class="mb-2 text-sm font-semibold text-muted">{{ t('businessSettings.notices.who') }}</p>
        <div class="flex flex-wrap gap-2" role="group" :aria-labelledby="`reach-${channel}`">
          <button
            v-for="role in audienceRoles"
            :key="role"
            type="button"
            class="pressable min-h-11 min-w-14 rounded-lg px-3 font-semibold"
            :class="reaches(channel).includes(role) ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
            :aria-pressed="reaches(channel).includes(role)"
            @click="toggle(channel, role)"
          >
            {{ who[role]() }}
          </button>
        </div>
      </div>
      <p v-if="errorOf(channel)" class="flex items-center gap-1.5 px-3 pb-3 text-sm font-semibold text-problem" role="alert">
        <AppIcon name="alert" :size="16" />{{ errorOf(channel) }}
      </p>
      <p v-else-if="savedHere(channel)" class="ui-motion-enter flex items-center gap-1.5 px-3 pb-3 text-sm text-ok" role="status">
        <AppIcon name="check" :size="16" />{{ t('businessSettings.saved') }}
      </p>
    </div>
  </div>
</template>
