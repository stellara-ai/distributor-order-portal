<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { type PersonChannel, personChannels } from '@core/notifications'

/**
 * The channels the office offers one person, as chips: email, phone alerts, texts, WhatsApp. The
 * person may silence any of them; in-app is everyone's. Texts still wait for the person's own yes.
 */
const props = defineProps<{ value: readonly PersonChannel[] }>()
const emit = defineEmits<{ change: [channels: PersonChannel[]] }>()
const { t } = useI18n()

const names: Record<PersonChannel, () => string> = {
  email: () => t('businessSettings.notices.email'),
  push: () => t('businessSettings.notices.push'),
  sms: () => t('businessSettings.notices.sms'),
  whatsapp: () => t('businessSettings.notices.whatsapp'),
}

function toggle(channel: PersonChannel) {
  emit('change', personChannels.filter((item) => (item === channel ? !props.value.includes(item) : props.value.includes(item))))
}
</script>

<template>
  <div>
    <p id="person-channels" class="font-semibold">{{ t('businessSettings.users.channels') }}</p>
    <p class="mb-2 text-sm text-muted">{{ t('businessSettings.users.channelsHint') }}</p>
    <div class="flex flex-wrap gap-2" role="group" aria-labelledby="person-channels">
      <button
        v-for="channel in personChannels"
        :key="channel"
        type="button"
        class="pressable min-h-11 min-w-14 rounded-lg px-3 font-semibold"
        :class="value.includes(channel) ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
        :aria-pressed="value.includes(channel)"
        @click="toggle(channel)"
      >
        {{ names[channel]() }}
      </button>
    </div>
  </div>
</template>
