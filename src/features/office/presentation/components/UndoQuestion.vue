<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

/** Before a confirmation is undone: the order may already be on its way. Keep confirmed is the default. */
defineProps<{ label: string }>()
const emit = defineEmits<{ undo: []; close: [] }>()

const { t } = useI18n()
const dialog = useTemplateRef('dialog')
const keepButton = useTemplateRef('keepButton')

async function open() {
  dialog.value?.showModal()
  await nextTick()
  keepButton.value?.focus()
}

function undo() {
  dialog.value?.close()
  emit('undo')
}

defineExpose({ open })
</script>

<template>
  <dialog
    ref="dialog"
    class="pointer-events-auto m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-ground p-5 text-ink outline-none shadow-float backdrop:bg-black/45"
    :aria-label="t('office.notice.undoTitle')"
    @close="emit('close')"
  >
    <h2 class="text-lg font-bold">{{ t('office.notice.undoTitle') }}</h2>
    <p class="mt-2 text-muted">{{ t('office.notice.undoWarning', { label }) }}</p>
    <div class="mt-5 flex flex-col gap-2">
      <button
        ref="keepButton"
        type="button"
        class="raised pressable min-h-12 rounded-lg bg-brand font-normal hc:font-semibold text-on-brand active:bg-brand-press"
        @click="dialog?.close()"
      >
        {{ t('office.notice.keepConfirmed') }}
      </button>
      <button
        type="button"
        class="raised pressable min-h-12 rounded-lg border border-problem font-semibold text-problem active:bg-problem-tint"
        @click="undo"
      >
        {{ t('office.notice.undoConfirm') }}
      </button>
    </div>
  </dialog>
</template>
