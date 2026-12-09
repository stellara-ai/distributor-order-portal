<script setup lang="ts">
import type { SendAnswer } from '@core/scheduledSends'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'

/**
 * A favorite's send of today that needs no one, or someone: told of (it goes at its time; stop this
 * one, or stop it sending on its own), or held and asking (send it, or not; we wait until ordering
 * closes). Above every other prompt on the usual list.
 */
defineProps<{
  kind: 'held' | 'heads_up'
  /** The sentence that says what is happening, ready to show. */
  words: string
  busy: boolean
  failed: boolean
  locked: boolean
}>()
const emit = defineEmits<{ answer: [answer: SendAnswer]; open: [] }>()

const { t } = useI18n()
const button = 'raised pressable min-h-12 rounded-lg px-3 font-semibold disabled:opacity-60'
</script>

<template>
  <section class="mx-3 mt-2 flex flex-col gap-3 rounded-lg border border-brand-edge bg-chosen p-3 max-sm:mx-1.5 sm:mx-0" :aria-label="t('favorites.auto.label')" aria-live="polite">
    <p class="flex items-start gap-2">
      <AppIcon name="repeat" :size="20" class="mt-0.5 shrink-0 text-brand-text" />
      <span class="min-w-0 [overflow-wrap:anywhere]">
        <button type="button" class="pressable -mx-1 rounded px-1 text-left font-semibold underline-offset-4 hover:underline active:bg-brand-tint" @click="emit('open')">{{ words }}</button>
        <span v-if="kind === 'held'" class="block text-sm text-muted">{{ t('favorites.auto.wait') }}</span>
      </span>
    </p>
    <div class="grid grid-cols-2 gap-2 @max-[17rem]/app:grid-cols-1">
      <template v-if="kind === 'held'">
        <AsyncButton :class="[button, 'bg-brand text-on-brand active:bg-brand-press']" :busy="busy" :disabled="locked" :label="t('favorites.auto.send')" :busy-label="t('common.saving')" @click="emit('answer', 'send')" />
        <button type="button" :class="[button, 'border border-key-edge bg-key active:bg-tap']" :disabled="busy" @click="emit('answer', 'dont_send')">{{ t('favorites.auto.dontSend') }}</button>
      </template>
      <template v-else>
        <button type="button" :class="[button, 'border border-key-edge bg-key active:bg-tap']" :disabled="busy" @click="emit('answer', 'stop')">{{ t('favorites.auto.stop') }}</button>
        <button type="button" :class="[button, 'border border-key-edge bg-key active:bg-tap']" :disabled="busy" @click="emit('answer', 'stop_schedule')">{{ t('favorites.auto.stopAll') }}</button>
      </template>
    </div>
    <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('favorites.auto.failed') }}</p>
  </section>
</template>
