<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'

/** Before the office is asked to cancel an order: it decides, and what was not saved is lost. Keeping the order is the default. */
defineProps<{ reference: string; unsaved: boolean; busy: boolean; failed: boolean }>()
const emit = defineEmits<{ ask: [] }>()

const { t } = useI18n()
const dialog = useTemplateRef('dialog')
const keepButton = useTemplateRef('keepButton')

async function open() {
  dialog.value?.showModal()
  await nextTick()
  keepButton.value?.focus()
}

defineExpose({ open, close: () => dialog.value?.close() })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-ground p-5 text-ink outline-none shadow-float backdrop:bg-black/45"
    :aria-label="t('order.cancel.askTitle', { reference })"
  >
    <h2 class="text-lg font-bold">{{ t('order.cancel.askTitle', { reference }) }}</h2>
    <p class="mt-2 text-muted">{{ t('order.cancel.askBody') }}</p>
    <p v-if="unsaved" class="mt-2 text-muted">{{ t('order.cancel.askUnsaved') }}</p>
    <p v-if="failed" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ t('order.cancel.failed') }}</p>
    <div class="mt-5 flex flex-col gap-2">
      <button
        ref="keepButton"
        type="button"
        class="raised pressable min-h-12 rounded-lg bg-brand px-4 font-normal hc:font-semibold text-on-brand active:bg-brand-press"
        @click="dialog?.close()"
      >
        {{ t('order.cancel.keep') }}
      </button>
      <AsyncButton
        class="raised pressable min-h-12 rounded-lg border border-problem px-4 font-semibold text-problem active:bg-problem-tint disabled:opacity-60"
        :busy="busy"
        :label="t('order.cancel.ask')"
        :busy-label="t('order.cancel.asking')"
        @click="emit('ask')"
      />
    </div>
  </dialog>
</template>
