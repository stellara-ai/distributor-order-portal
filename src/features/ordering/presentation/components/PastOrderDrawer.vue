<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { PastOrder } from '../../model'
import PastOrderLines from './PastOrderLines.vue'

defineProps<{ order: PastOrder }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const format = useFormat()
const titleId = useId()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

defineExpose({
  open: () => {
    if (!dialog.value?.open) dialog.value?.showModal()
  },
  close: () => dialog.value?.close(),
})
</script>

<template>
  <dialog
    ref="dialog"
    class="ui-order-drawer fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-ground p-0 text-ink shadow-float backdrop:bg-black/45 sm:w-[26rem]"
    :aria-labelledby="titleId"
    @click.self="dialog?.close()"
    @close="emit('close')"
  >
    <div class="flex h-full min-h-0 flex-col">
      <header class="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div class="min-w-0">
          <h2 :id="titleId" class="text-lg font-bold">{{ t('order.forDay', { day: format.day(order.deliveryDate) }) }}</h2>
          <p class="text-sm text-muted">{{ t('order.sentAt', { reference: order.reference, time: format.dateTime(order.sentAt) }) }}</p>
        </div>
        <button
          type="button"
          class="pressable -mr-2 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-well"
          :aria-label="t('order.close')"
          @click="dialog?.close()"
        >
          <AppIcon name="close" />
        </button>
      </header>

      <PastOrderLines :order="order" class="min-h-0 flex-1 px-4 py-3" />
    </div>
  </dialog>
</template>
