<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { mayMoveTo } from '@core/deliveryMove'
import type { CorrectionMethod } from '@core/order'
import type { IsoDate } from '@core/ordering'

import BarTools from '@/shared/BarTools.vue'
import DateSheet from '@/shared/DateSheet.vue'
import type { OfficeOrder } from '../../model'
import type { LineEditing } from '../../model/lines'
import CancelOrderSheet from '../components/CancelOrderSheet.vue'
import CorrectInvoiceSheet from '../components/CorrectInvoiceSheet.vue'
import InvoicePrinting from './InvoicePrinting.vue'
import type { useOffice } from './useOffice'
import { useOrderBar } from './useOrderBar'
import type { useOrderTools } from './useOrderTools'

/**
 * The open order's tools in a phone's bottom toolbar, the same on its own page and in the queue:
 * print its invoice, call whoever sent it while it is late, change its day, mark it delivered
 * without a signature, and, always under More, Void invoice or Cancel order. Holds the sheets they
 * open; a new day is handed back with `move`, as each screen settles it in its own way.
 */
const props = defineProps<{
  order: OfficeOrder
  office: ReturnType<typeof useOffice>
  tools: ReturnType<typeof useOrderTools>
  editing: LineEditing
  /** The office's view the order was opened from, kept through marking it delivered. */
  view?: string
}>()
const emit = defineEmits<{ move: [day: IsoDate] }>()

const { t } = useI18n()
const { barTools, about } = useOrderBar(
  computed(() => props.order),
  { office: props.office, tools: props.tools, editing: computed(() => props.editing), view: computed(() => props.view) },
)
const invoice = computed(() => (props.tools.invoice.state.value?.kind === 'ready' ? props.tools.invoice.state.value : undefined))
const today = computed(() => props.office.today.value)

const printer = useTemplateRef('printer')
const daySheet = useTemplateRef('daySheet')
const cancelSheet = useTemplateRef('cancelSheet')
const correctSheet = useTemplateRef('correctSheet')

function pick(key: string) {
  if (key === 'print') printer.value?.press()
  else if (key === 'day') daySheet.value?.open()
  else if (key === 'cancel') cancelSheet.value?.open()
  else if (key === 'void') correctSheet.value?.open()
}

async function correctIt(reason: string, method: CorrectionMethod, cancel: boolean) {
  if (await props.tools.voidIt(reason, method, cancel)) correctSheet.value?.close()
}
async function cancelIt(reason: string) {
  if (await props.tools.cancelIt(reason)) cancelSheet.value?.close()
}
</script>

<template>
  <BarTools :tools="barTools" :title="t('office.orderRef', { reference: order.reference })" @use="pick" />
  <InvoicePrinting v-if="invoice" :key="order.reference" ref="printer" :reference="order.reference" :number="invoice.number" :url="invoice.url" />
  <DateSheet
    v-if="today"
    ref="daySheet"
    :chosen="order.deliveryDate"
    :today="today"
    :allowed="(day: IsoDate) => mayMoveTo(day, today ?? day, office.dayMove.value.deliveryWeekdays)"
    @choose="emit('move', $event)"
  />
  <CancelOrderSheet
    ref="cancelSheet"
    :reference="order.reference"
    :about="about"
    :busy="office.cancelling.value"
    :error="office.cancelFailed.value ? t('office.businessCancel.failed') : undefined"
    @cancel="cancelIt"
  />
  <CorrectInvoiceSheet
    v-if="tools.correctable.value"
    ref="correctSheet"
    :number="tools.correctable.value"
    :about="about"
    :method="tools.correction.method.value"
    :busy="tools.correction.correctingBusy.value"
    :error="tools.correction.correctFailed.value ? t('office.correction.failed') : undefined"
    @correct="correctIt"
  />
</template>
