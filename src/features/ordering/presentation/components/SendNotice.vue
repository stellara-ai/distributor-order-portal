<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { SendState } from '../../model'

/**
 * What became of the last press of Send, shown beside the button that was pressed:
 * why the order cannot be changed just now, or that the office does not have it.
 */
const props = defineProps<{
  state: SendState
  /** The office is known not to have the order: said until it is sent again or this is closed. */
  notSent: boolean
  /** False where the main button already offers to check again. */
  offerCheck: boolean
}>()
const emit = defineEmits<{ check: []; dismiss: [] }>()

const { t } = useI18n()

const message = computed(() => {
  if (props.state === 'idle') return t('order.notSentYet')
  if (props.state === 'sending') return t('order.sendingBanner')
  if (props.state === 'waiting') return t('order.sendWaiting')
  if (props.state === 'checkFailed') return t('order.sendCheckFailed')
  return t('order.sendChecking')
})

const icon = computed(() => {
  if (props.state === 'waiting') return 'offline'
  return props.state === 'idle' || props.state === 'checkFailed' ? 'alert' : 'history'
})
</script>

<template>
  <div
    v-if="state !== 'idle' || notSent"
    class="flex max-h-[45dvh] items-start gap-2 overflow-y-auto overscroll-contain bg-waiting-tint px-4 py-2.5 text-sm text-waiting"
    role="status"
  >
    <AppIcon :name="icon" :size="20" class="mt-0.5 shrink-0" />
    <div class="min-w-0 flex-1">
      <p class="font-semibold">{{ message }}</p>
      <p v-if="state !== 'idle'">{{ t('order.lockedNote') }}</p>
      <button
        v-if="state === 'checkFailed' && offerCheck"
        type="button"
        class="pressable mt-1.5 min-h-11 rounded-lg border border-waiting bg-ground px-4 font-bold active:bg-waiting-tint"
        @click="emit('check')"
      >
        {{ t('order.checkAgain') }}
      </button>
    </div>
    <button
      v-if="state === 'idle'"
      type="button"
      class="pressable -my-2 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-ground/60"
      :aria-label="t('order.close')"
      @click="emit('dismiss')"
    >
      <AppIcon name="close" :size="20" />
    </button>
  </div>
</template>
