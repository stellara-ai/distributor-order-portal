<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { offeredChannels } from '@core/notifications'
import { type SettingKey, type SwitchableChannel, switchableChannels } from '@core/settings'
import AppIcon from '@/shared/AppIcon.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import type { SettingEdit } from '../../../model/settings'

/**
 * Which channels the business tells people on at all. In-app is always on. Texts and WhatsApp cost
 * the business per message. Which of these each person gets is set on the person, and they may
 * silence any. A channel the app cannot send on yet says so; its switch is kept for when it can.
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
const isOn = (channel: SwitchableChannel) => props.get(`channels.${channel}`) === true
function hint(channel: SwitchableChannel): string | undefined {
  const paid = channel === 'sms' || channel === 'whatsapp'
  const sending = offeredChannels.includes(channel)
  if (paid) return sending ? t('businessSettings.notices.paid') : t('businessSettings.notices.paidSoon')
  return sending ? undefined : t('businessSettings.notices.soon')
}

function flip(channel: SwitchableChannel) {
  emit('save', [{ key: `channels.${channel}`, value: !isOn(channel) }])
}

const errorOf = (channel: SwitchableChannel) => props.errors[`channels.${channel}`]
const savedHere = (channel: SwitchableChannel) => props.saved === `channels.${channel}`
</script>

<template>
  <div class="divide-y divide-line">
    <p class="px-4 py-3 text-sm text-muted">{{ t('businessSettings.notices.inApp') }}</p>
    <div v-for="channel in switchableChannels" :key="channel" class="px-1 py-1">
      <ToggleSwitch :label="names[channel]()" :hint="hint(channel)" :on="isOn(channel)" @flip="flip(channel)" />
      <p v-if="errorOf(channel)" class="flex items-center gap-1.5 px-3 pb-3 text-sm font-semibold text-problem" role="alert">
        <AppIcon name="alert" :size="16" />{{ errorOf(channel) }}
      </p>
      <p v-else-if="savedHere(channel)" class="ui-motion-enter flex items-center gap-1.5 px-3 pb-3 text-sm text-ok" role="status">
        <AppIcon name="check" :size="16" />{{ t('businessSettings.saved') }}
      </p>
    </div>
  </div>
</template>
