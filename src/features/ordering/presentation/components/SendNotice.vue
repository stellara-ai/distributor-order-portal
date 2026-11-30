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
  /** The server refused it: this person may not send it here. */
  notAllowed?: boolean
  /** For a sent order being changed: whether someone else changed it meanwhile, or the office confirmed it, with changes unsaved or not. */
  change?: 'open' | 'updated' | 'closed' | 'closedUnsaved'
  /** With a change closed: because of a cancellation. */
  canceled?: boolean
  /** False where the main button already offers to check again. */
  offerCheck: boolean
}>()
const emit = defineEmits<{ check: []; dismiss: [] }>()

const { t } = useI18n()

const closed = computed(() => props.change === 'closed' || props.change === 'closedUnsaved')

const message = computed(() => {
  if (props.notAllowed && props.state === 'idle') return t('common.notAllowed')
  if (closed.value && props.canceled) return props.change === 'closed' ? t('order.cancel.closed') : t('order.cancel.closedUnsaved')
  if (closed.value) return props.change === 'closed' ? t('order.change.closed') : t('order.change.closedUnsaved')
  if (props.state === 'idle') {
    if (props.change === 'updated') return t('order.change.notSavedUpdated')
    return props.change ? t('order.change.notSaved') : t('order.notSentYet')
  }
  if (props.state === 'sending') return props.change ? t('order.change.sending') : t('order.sendingBanner')
  if (props.state === 'waiting') return props.change ? t('order.change.waiting') : t('order.sendWaiting')
  if (props.state === 'checkFailed') return props.change ? t('order.change.checkFailed') : t('order.sendCheckFailed')
  return props.change ? t('order.change.checking') : t('order.sendChecking')
})

const icon = computed(() => {
  if (props.state === 'waiting') return 'offline'
  return props.state === 'idle' || props.state === 'checkFailed' ? 'alert' : 'history'
})
</script>

<template>
  <div
    v-if="state !== 'idle' || notSent || notAllowed || closed"
    class="ui-motion-enter flex max-h-[45dvh] items-start gap-2 overflow-y-auto overscroll-contain bg-waiting-tint px-4 py-2.5 text-sm text-waiting"
    role="status"
  >
    <AppIcon :name="icon" :size="20" class="mt-0.5 shrink-0" />
    <div class="min-w-0 flex-1">
      <p class="font-semibold">{{ message }}</p>
      <p v-if="state !== 'idle'">{{ t('order.lockedNote') }}</p>
      <button
        v-if="state === 'checkFailed' && offerCheck"
        type="button"
        class="raised pressable mt-1.5 min-h-11 rounded-lg border border-waiting-edge bg-chosen px-4 font-bold active:bg-waiting-tint"
        @click="emit('check')"
      >
        {{ t('order.checkAgain') }}
      </button>
    </div>
    <button
      v-if="state === 'idle' && !closed"
      type="button"
      class="pressable -my-2 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-ground/60"
      :aria-label="t('order.close')"
      @click="emit('dismiss')"
    >
      <AppIcon name="close" :size="20" />
    </button>
  </div>
</template>
