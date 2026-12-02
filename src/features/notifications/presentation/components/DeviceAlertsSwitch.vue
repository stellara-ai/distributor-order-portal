<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import InstallHelp from '@/shared/InstallHelp.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import type { DeviceAlerts } from '../../model'

/**
 * App alerts on this device: one switch, saying why it cannot be turned on where it cannot (an
 * iPhone outside the installed app, alerts blocked in the browser, a browser without them).
 */
const props = defineProps<{ state: DeviceAlerts; busy: boolean; failed: boolean }>()
const emit = defineEmits<{ set: [on: boolean] }>()
const { t } = useI18n()
const help = useTemplateRef('help')

const hint = computed(() => {
  if (props.state === 'on') return t('notifications.alerts.on')
  if (props.state === 'off') return t('notifications.alerts.off')
  if (props.state === 'install_first') return t('notifications.alerts.installFirst')
  if (props.state === 'blocked') return t('notifications.alerts.blocked')
  return t('notifications.alerts.unsupported')
})
const changeable = computed(() => props.state === 'on' || props.state === 'off')
</script>

<template>
  <div>
    <ToggleSwitch :label="t('notifications.alerts.title')" :hint="hint" :on="state === 'on'" :disabled="busy || !changeable" flush @flip="emit('set', state !== 'on')" />
    <button v-if="state === 'install_first'" type="button" class="pressable min-h-11 rounded-lg text-sm font-semibold text-brand-text underline underline-offset-4" @click="help?.open()">
      {{ t('notifications.alerts.howInstall') }}
    </button>
    <p v-if="failed" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ t('notifications.alerts.failed') }}</p>
    <InstallHelp ref="help" />
  </div>
</template>
