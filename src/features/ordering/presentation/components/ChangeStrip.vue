<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * Above every ordering screen while a sent order is being changed: which order, whether
 * anything waits to be saved, and the way out. Leaving with changes asks first.
 */
const props = defineProps<{
  reference: string
  /** Something differs from what the office has. */
  made: boolean
  /** Someone else changed the order meanwhile, and their changes were taken in. */
  updated: boolean
  /** The office confirmed it, or it was asked to be canceled: nothing more can be saved. */
  closed: boolean
  /** It closed because of a cancellation. */
  canceled: boolean
  /** A save is being settled. */
  locked: boolean
}>()
const emit = defineEmits<{ leave: [] }>()

const { t } = useI18n()
const dialog = useTemplateRef('dialog')

// What was lost is said beside the Save button; here, only that this is over.
const notice = computed(() => {
  if (props.closed) return props.canceled ? t('order.cancel.closed') : t('order.change.closed')
  if (props.updated) return t('order.change.updated')
  return undefined
})
// The ordinary states fit beside the order's number, so the strip is one line on a phone.
const state = computed(() => (props.made ? t('order.change.unsavedShort') : t('order.change.unchangedShort')))

function leave() {
  if (props.made && !props.closed) dialog.value?.open()
  else emit('leave')
}

</script>

<template>
  <section
    class="border-b"
    :class="closed || updated ? 'border-waiting bg-waiting-tint text-waiting' : 'border-line bg-brand-tint text-ink'"
    :aria-label="t('order.change.strip', { reference })"
  >
    <div class="mx-auto flex max-w-[112.5rem] items-center gap-2 py-0.5 pr-2 pl-4 desk:px-8">
      <AppIcon :name="closed || updated ? 'alert' : 'edit'" :size="20" />
      <div class="min-w-0 flex-1 py-1" role="status">
        <!-- Wraps rather than cuts: one line on most phones, two on the narrowest. -->
        <p class="leading-snug">
          <span class="font-bold">{{ t('order.change.stripShort', { reference }) }}</span>
          <template v-if="!notice">{{ t('order.summary.separator') }}<span class="whitespace-nowrap">{{ state }}</span></template>
        </p>
        <p v-if="notice" class="text-sm leading-snug">{{ notice }}</p>
      </div>
      <button
        type="button"
        class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 active:bg-ground/60 disabled:opacity-60"
        :disabled="locked"
        @click="leave"
      >
        {{ made && !closed ? t('order.change.discard') : t('order.close') }}
      </button>
    </div>
    <ConfirmSheet
      ref="dialog"
      :title="t('order.change.discardTitle')"
      :body="t('order.change.discardBody', { reference })"
      :action-label="t('order.change.discardConfirm')"
      :safe-label="t('order.change.keep')"
      @confirm="emit('leave')"
    />
  </section>
</template>
