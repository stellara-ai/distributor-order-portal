<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { InvoiceLinkState } from '@/shared/invoiceLink'
import type { HistoryRecord } from '@/shared/orderHistory'
import type { PastOrder } from '../../model'
import PastOrderContent from './PastOrderContent.vue'

/** On a phone or tablet, the order opened from "Your orders", over the list. */
defineProps<{
  order: PastOrder
  photos: ReadonlyMap<string, string>
  changing: boolean
  canChange: boolean
  canOrderAgain: boolean
  withdrawFailed: boolean
  withdrawing: boolean
  signature?: string
  invoice?: InvoiceLinkState
  records?: readonly HistoryRecord[]
}>()
const emit = defineEmits<{ close: []; change: []; withdraw: []; orderAgain: []; readInvoice: [] }>()

const { t } = useI18n()
const headingId = useId()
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
    class="ui-order-drawer fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-chosen p-0 text-ink shadow-float backdrop:bg-black/45 sm:w-[26rem]"
    :aria-labelledby="headingId"
    @click.self="dialog?.close()"
    @close="emit('close')"
  >
    <PastOrderContent
      class="h-full pt-[env(safe-area-inset-top,0px)]"
      v-bind="$props"
      :heading-id="headingId"
      @change="emit('change')"
      @withdraw="emit('withdraw')"
      @order-again="emit('orderAgain')"
      @read-invoice="emit('readInvoice')"
    >
      <template #close>
        <button
          type="button"
          class="pressable -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-well"
          :aria-label="t('order.close')"
          @click="dialog?.close()"
        >
          <AppIcon name="close" />
        </button>
      </template>
    </PastOrderContent>
  </dialog>
</template>
