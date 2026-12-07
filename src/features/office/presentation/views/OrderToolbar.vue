<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CorrectionMethod } from '@core/order'
import { signatureAhead } from '@core/signing'

import BarTools from '@/shared/BarTools.vue'
import type { OfficeOrder, ReasonPick } from '../../model'
import type { LineEditing } from '../../model/lines'
import CancelOrderSheet from '../components/CancelOrderSheet.vue'
import CorrectInvoiceSheet from '../components/CorrectInvoiceSheet.vue'
import RecordPaymentSheet from '../components/RecordPaymentSheet.vue'
import CreditMemoSheet from '../components/credits/CreditMemoSheet.vue'
import { useCreditMemo } from './useCreditMemo'
import InvoicePrinting from './InvoicePrinting.vue'
import { useRecordPayment } from './useRecordPayment'
import { useActionReasons } from './useActionReasons'
import type { useOffice } from './useOffice'
import { useOrderBar } from './useOrderBar'
import type { useOrderTools } from './useOrderTools'

/**
 * The open order's tools in a phone's bottom toolbar, the same on its own page and in the queue:
 * View invoice in its place, and the rest under Actions: print it, sign it, call whoever sent it
 * while it is late, mark it delivered without a signature, record a payment, credit part of a delivered invoice, and, last and apart, Void invoice or
 * Cancel order. Holds the sheets they open. Its day is
 * changed on the order's delivery line.
 */
const props = defineProps<{
  order: OfficeOrder
  office: ReturnType<typeof useOffice>
  tools: ReturnType<typeof useOrderTools>
  editing: LineEditing
  /** The office's view the order was opened from, kept through marking it delivered. */
  view?: string
}>()

const { t } = useI18n()
const { lead, barTools, about } = useOrderBar(
  computed(() => props.order),
  { office: props.office, tools: props.tools, editing: computed(() => props.editing), view: computed(() => props.view) },
)
/** Under the Actions sheet's title: the location the order is for, and where it stands. */
const detail = computed(() => {
  const { status } = props.order
  const stage = status === 'sent' ? t('office.status.sent') : status === 'confirmed' ? t('office.status.confirmed') : status === 'delivered' ? t('office.status.delivered') : t('office.status.canceled')
  return `${props.order.location.name} · ${stage}`
})
const invoice = computed(() => (props.tools.invoice.state.value?.kind === 'ready' ? props.tools.invoice.state.value : undefined))

const printer = useTemplateRef('printer')
const cancelSheet = useTemplateRef('cancelSheet')
const correctSheet = useTemplateRef('correctSheet')
const reasons = useActionReasons()
const paySheet = useTemplateRef('paySheet')
const recording = useRecordPayment()

/** Record payment: the sheet for its invoice, the client's other owed invoices beside it. */
function recordPayment() {
  const { payment } = props.order
  if (!payment) return
  recording.start(payment.clientId, props.order.location.clientName)
  paySheet.value?.open([payment.invoiceId])
}
async function savePayment(payment: Parameters<typeof recording.save>[0]) {
  if (await recording.save(payment)) paySheet.value?.close()
}

/** Credit memo: the sheet for its invoice's lines. */
const creditSheet = useTemplateRef('creditSheet')
const credit = useCreditMemo()
function creditMemo() {
  const { payment } = props.order
  if (!payment) return
  credit.start(payment.invoiceId)
  creditSheet.value?.open()
}
async function issueCredit(asked: Parameters<typeof credit.save>[0]) {
  if (await credit.save(asked)) creditSheet.value?.close()
}
const creditAbout = computed(() => (credit.invoice.value ? `${props.order.location.name}${t('order.summary.separator')}${t('office.invoiceShort', { number: credit.invoice.value.number })}` : props.order.location.name))

function pick(key: string) {
  if (key === 'print') printer.value?.press()
  else if (key === 'pay') recordPayment()
  else if (key === 'credit') creditMemo()
  else if (key === 'cancel') cancelSheet.value?.open()
  else if (key === 'void') correctSheet.value?.open()
}

async function correctIt(pick: ReasonPick, method: CorrectionMethod, cancel: boolean) {
  if (await props.tools.voidIt(pick, method, cancel)) correctSheet.value?.close()
}
async function cancelIt(pick: ReasonPick) {
  if (await props.tools.cancelIt(pick)) cancelSheet.value?.close()
}
</script>

<template>
  <BarTools :lead="lead" :tools="barTools" :title="t('office.orderRef', { reference: order.reference })" :detail="detail" @use="pick" />
  <InvoicePrinting v-if="invoice" :key="order.reference" ref="printer" :reference="order.reference" :number="invoice.number" :url="invoice.url" />
  <RecordPaymentSheet
    v-if="order.payment && office.today.value"
    ref="paySheet"
    :client-name="order.location.clientName"
    :owed="recording.owed.value"
    :loading="recording.loading.value"
    :today="office.today.value"
    :busy="recording.busy.value"
    :error="recording.failed.value"
    @save="savePayment"
  />
  <CreditMemoSheet
    v-if="order.payment && order.status === 'delivered'"
    ref="creditSheet"
    :invoice="credit.invoice.value"
    :loading="credit.loading.value"
    :busy="credit.busy.value"
    :error="credit.failed.value"
    :about="creditAbout"
    :owed-cents="order.payment.owedCents"
    @issue="issueCredit"
  />
  <CancelOrderSheet
    ref="cancelSheet"
    :reference="order.reference"
    :about="about"
    :busy="office.cancelling.value"
    :error="office.cancelFailed.value ? t('office.businessCancel.failed') : undefined"
    :reasons="reasons"
    @cancel="cancelIt"
  />
  <CorrectInvoiceSheet
    v-if="tools.correctable.value"
    ref="correctSheet"
    :number="tools.correctable.value"
    :about="about"
    :signed-by="signatureAhead(order)?.signerName"
    :paid="order.payment && { cents: order.payment.paidCents, client: order.location.clientName }"
    :method="tools.correction.method.value"
    :reasons="reasons"
    :busy="tools.correction.correctingBusy.value"
    :error="tools.correction.correctFailed.value ? t('office.correction.failed') : undefined"
    @correct="correctIt"
  />
</template>
