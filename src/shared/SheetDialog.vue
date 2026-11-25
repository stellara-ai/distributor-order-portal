<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** A sheet from the bottom on a phone, a dialog in the middle of anything wider. Escape, the close button and a tap outside all close it. */
defineProps<{ title: string }>()

const { t } = useI18n()
const id = useId()
const dialog = useTemplateRef('dialog')

defineExpose({
  open: () => dialog.value?.showModal(),
  close: () => dialog.value?.close(),
})
</script>

<template>
  <dialog
    ref="dialog"
    class="m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl bg-ground p-0 text-ink shadow-float backdrop:bg-black/45 sm:m-auto sm:max-w-md sm:rounded-2xl"
    :aria-labelledby="id"
    @click.self="dialog?.close()"
  >
    <div class="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-ground px-4 py-2">
      <h2 :id="id" class="text-lg font-bold">{{ title }}</h2>
      <button
        type="button"
        class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well"
        :aria-label="t('order.close')"
        @click="dialog?.close()"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <slot />
  </dialog>
</template>
