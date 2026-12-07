<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { InvoiceStanding } from '@core/payments'
import type { InvoiceLinkState } from '@/shared/invoiceLink'
import type { HistoryRecord } from '@/shared/orderHistory'
import type { PastOrder } from '../../model'
import SideDrawer from '@/shared/SideDrawer.vue'
import PastOrderContent from './PastOrderContent.vue'

/** On a phone or tablet, the order opened from "Your orders", over the list. */
defineProps<{
  order: PastOrder
  photos: ReadonlyMap<string, string>
  changing: boolean
  canChange: boolean
  canOrderAgain: boolean
  mayOrder?: boolean
  withdrawFailed: boolean
  withdrawing: boolean
  signature?: string
  invoice?: InvoiceLinkState
  records?: readonly HistoryRecord[]
  star?: { on: boolean; scheduled: boolean }
  standing?: InvoiceStanding
}>()
const emit = defineEmits<{ close: []; change: []; withdraw: []; orderAgain: []; readInvoice: []; star: [] }>()

const { t } = useI18n()
const headingId = useId()
const drawer = useTemplateRef('drawer')

defineExpose({
  open: () => drawer.value?.open(),
  close: () => drawer.value?.close(),
})
</script>

<template>
  <SideDrawer ref="drawer" fill="card" :title="t('order.number', { reference: order.reference })" @close="emit('close')">
    <PastOrderContent
      class="h-full pt-[env(safe-area-inset-top,0px)]"
      v-bind="$props"
      :heading-id="headingId"
      @change="emit('change')"
      @withdraw="emit('withdraw')"
      @order-again="emit('orderAgain')"
      @read-invoice="emit('readInvoice')"
      @star="emit('star')"
    >
      <template #close>
        <button
          type="button"
          class="pressable -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-well"
          :aria-label="t('order.close')"
          data-vaul-no-drag
          @click="drawer?.close()"
        >
          <AppIcon name="close" />
        </button>
      </template>
    </PastOrderContent>
  </SideDrawer>
</template>
