<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { SwitchableChannel } from '@core/settings'
import { useEventWords } from '@/shared/eventWords'
import type { ClosedReason } from '../../../model/events'

/**
 * The channels the business tells people on at all, as chips over its events: In-app always; the
 * others on or off for everyone. One the app cannot send on yet is shown but cannot be pressed, and
 * says why when tapped. Which events go out on each is the grid's.
 */
const props = defineProps<{ on: Partial<Record<SwitchableChannel, boolean>>; soon: Partial<Record<string, ClosedReason>>; disabled?: boolean }>()
const emit = defineEmits<{ flip: [channel: SwitchableChannel, on: boolean]; why: [message: string] }>()
const { t } = useI18n()
const words = useEventWords()

const order = ['email', 'push', 'sms', 'whatsapp'] as const
const isSoon = (channel: SwitchableChannel) => props.soon[channel] === 'soon'
function press(channel: SwitchableChannel) {
  if (isSoon(channel)) emit('why', words.closed('soon', channel))
  else emit('flip', channel, props.on[channel] !== true)
}
</script>

<template>
  <div>
    <p id="event-channels" class="font-semibold">{{ t('events.channels.label') }}</p>
    <p class="mb-1.5 text-sm text-muted">{{ t('events.channels.hint') }}</p>
    <div class="flex flex-wrap gap-2" role="group" aria-labelledby="event-channels">
      <button type="button" class="pressable min-h-11 rounded-lg bg-brand px-3 font-semibold text-on-brand" aria-pressed="true" aria-disabled="true" @click="emit('why', t('events.closed.inApp'))">
        {{ words.column('in_app') }}
      </button>
      <button
        v-for="channel in order"
        :key="channel"
        type="button"
        class="pressable min-h-11 rounded-lg px-3 font-semibold disabled:opacity-60"
        :class="isSoon(channel) ? 'border border-dashed border-line bg-ground text-faint' : on[channel] ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
        :aria-pressed="!isSoon(channel) && on[channel] === true"
        :aria-disabled="isSoon(channel) || undefined"
        :disabled="disabled"
        @click="press(channel)"
      >
        <span class="block leading-tight">{{ words.column(channel) }}</span>
        <span v-if="isSoon(channel)" class="block text-xs leading-tight font-normal">{{ t('events.soon') }}</span>
      </button>
    </div>
  </div>
</template>
