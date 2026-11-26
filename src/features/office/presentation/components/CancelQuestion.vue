<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

/** Canceling an order cannot be undone, so it asks first. Keeping it is the default. */
defineProps<{ reference: string }>()
const emit = defineEmits<{ cancel: [] }>()

const { t } = useI18n()
const dialog = useTemplateRef('dialog')
const keepButton = useTemplateRef('keepButton')

async function open() {
  dialog.value?.showModal()
  await nextTick()
  keepButton.value?.focus()
}

function cancel() {
  dialog.value?.close()
  emit('cancel')
}

defineExpose({ open })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-ground p-5 text-ink outline-none shadow-float backdrop:bg-black/45"
    :aria-label="t('office.cancel.title', { reference })"
  >
    <h2 class="text-lg font-bold">{{ t('office.cancel.title', { reference }) }}</h2>
    <p class="mt-2 text-muted">{{ t('office.cancel.body') }}</p>
    <div class="mt-5 flex flex-col gap-2">
      <button
        ref="keepButton"
        type="button"
        class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key font-normal hc:font-semibold active:bg-tap"
        @click="dialog?.close()"
      >
        {{ t('order.back') }}
      </button>
      <button type="button" class="raised pressable min-h-12 rounded-lg bg-problem font-bold text-ground active:opacity-90" @click="cancel">
        {{ t('office.cancel.cancel') }}
      </button>
    </div>
  </dialog>
</template>
