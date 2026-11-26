<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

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

const message = computed(() => {
  // What was lost is said beside the Save button; here, only that this is over.
  if (props.closed) return props.canceled ? t('order.cancel.closed') : t('order.change.closed')
  if (props.updated) return t('order.change.updated')
  return props.made ? t('order.change.unsaved') : t('order.change.unchanged')
})

function leave() {
  if (props.made && !props.closed) dialog.value?.showModal()
  else emit('leave')
}

function discard() {
  dialog.value?.close()
  emit('leave')
}
</script>

<template>
  <section
    class="border-b"
    :class="closed || updated ? 'border-waiting bg-waiting-tint text-waiting' : 'border-line bg-brand-tint text-ink'"
    :aria-label="t('order.change.strip', { reference })"
  >
    <div class="mx-auto flex max-w-[88rem] items-center gap-2 py-1.5 pr-2 pl-4 desk:px-8">
      <AppIcon :name="closed || updated ? 'alert' : 'edit'" :size="20" />
      <div class="min-w-0 flex-1 py-1" role="status">
        <p class="leading-snug font-bold">{{ t('order.change.strip', { reference }) }}</p>
        <p class="text-sm leading-snug">{{ message }}</p>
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
    <dialog
      ref="dialog"
      class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-ground p-5 text-ink shadow-float backdrop:bg-black/45"
      :aria-label="t('order.change.discardTitle')"
    >
      <h2 class="text-lg font-bold">{{ t('order.change.discardTitle') }}</h2>
      <p class="mt-2 text-muted">{{ t('order.change.discardBody', { reference }) }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <!-- Focus starts on keeping the changes, so a second press of Enter loses nothing. -->
        <button
          type="button"
          autofocus
          class="raised pressable min-h-12 rounded-lg bg-brand px-4 font-normal hc:font-semibold text-on-brand active:bg-brand-press"
          @click="dialog?.close()"
        >
          {{ t('order.change.keep') }}
        </button>
        <button
          type="button"
          class="raised pressable min-h-12 rounded-lg border border-problem px-4 font-semibold text-problem active:bg-problem-tint"
          @click="discard"
        >
          {{ t('order.change.discardConfirm') }}
        </button>
      </div>
    </dialog>
  </section>
</template>
