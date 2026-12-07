<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'

import type { IsoDate } from '@core/ordering'

import AsyncButton from '@/shared/AsyncButton.vue'
import { useFormat } from '@/shared/format'
import { useApplyCredit, useOwedInvoicesQuery, usePaymentsQuery } from '../../data/queries'
import type { OfficeOrder } from '../../model'
import { useMethodWords } from '../components/methodWords'
import PaymentStatus from '../components/PaymentStatus.vue'
import RecordPaymentSheet from '../components/RecordPaymentSheet.vue'
import OrderCredits from './OrderCredits.vue'
import { useRecordPayment } from './useRecordPayment'

/**
 * Under an invoiced order, where its invoice stands with money (payments-spec.md, section 9): its
 * status, each payment that paid it (opening the payment's page), and for whoever keeps payments
 * Apply credit while the client has some, and once delivered its credit memos. Record payment and
 * Credit memo are here on a desk; a phone has them in Actions.
 */
const props = defineProps<{
  order: OfficeOrder & { payment: NonNullable<OfficeOrder['payment']> }
  /** The person keeps payments. */
  mayPay: boolean
  /** Today where the business is: the latest day a payment can have come. */
  today: IsoDate | undefined
  /** Record payment is in the phone's Actions sheet, not here. */
  toolsInBar?: boolean
}>()
const { t } = useI18n()
const route = useRoute()
const format = useFormat()
const methodWord = useMethodWords()

const payments = usePaymentsQuery(computed(() => ({ invoiceId: props.order.payment.invoiceId })))
const owes = computed(() => props.order.payment.owedCents > 0)
// The client's credit, read only where it could be applied.
const owed = useOwedInvoicesQuery(computed(() => (props.mayPay && owes.value ? props.order.payment.clientId : undefined)))
const credit = computed(() => owed.data.value?.creditCents ?? 0)
const apply = useApplyCredit()
const applyFailed = ref(false)
async function applyCredit() {
  applyFailed.value = false
  try {
    await apply.mutateAsync({ clientId: props.order.payment.clientId, invoiceId: props.order.payment.invoiceId, requestId: crypto.randomUUID() })
  } catch {
    applyFailed.value = true
  }
}

const recording = useRecordPayment()
const sheet = useTemplateRef('sheet')
function record() {
  recording.start(props.order.payment.clientId, props.order.location.clientName)
  sheet.value?.open([props.order.payment.invoiceId], { fold: true })
}
async function save(payment: Parameters<typeof recording.save>[0]) {
  if (await recording.save(payment)) sheet.value?.close()
}
const shown = computed(() => (payments.data.value ?? []).filter((payment) => payment.applications.some((item) => item.invoiceId === props.order.payment.invoiceId)))
const appliedHere = (payment: (typeof shown.value)[number]) =>
  payment.applications.filter((item) => item.invoiceId === props.order.payment.invoiceId).reduce((sum, item) => sum + item.appliedCents, 0)
</script>

<template>
  <section class="mt-4 rounded-lg bg-well px-4 py-3 max-sm:px-3" :aria-label="t('office.payment.heading')">
    <p class="quiet-label">{{ t('office.payment.heading') }}</p>
    <p class="mt-0.5"><PaymentStatus :payment="order.payment" /></p>
    <ul v-if="shown.length > 0" class="mt-1">
      <li v-for="payment in shown" :key="payment.id">
        <component
          :is="mayPay ? RouterLink : 'span'"
          :to="{ name: 'office-payment', params: { paymentId: payment.id }, query: { order: order.reference, ...(route.query.view ? { view: route.query.view } : {}) } }"
          class="flex min-h-11 items-center gap-2 text-sm"
          :class="mayPay ? 'pressable rounded-lg text-brand-text underline-offset-4 hover:underline' : ''"
        >
          <span class="tabular" :class="payment.reversed || appliedHere(payment) === 0 ? 'text-muted line-through' : ''">{{ format.money(appliedHere(payment)) }}</span>
          <span class="min-w-0 truncate">{{ [methodWord(payment.method), payment.reference].filter(Boolean).join(' ') }}{{ t('order.summary.separator') }}{{ format.dayOfMonth(payment.receivedOn) }}</span>
          <span v-if="payment.reversed" class="text-problem">{{ t('office.payment.reversedShort') }}</span>
        </component>
      </li>
    </ul>
    <div v-if="mayPay && owes" class="mt-2 flex flex-wrap gap-2">
      <button v-if="!toolsInBar" type="button" class="raised pressable min-h-11 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap" @click="record">
        {{ t('office.payment.record') }}
      </button>
      <AsyncButton
        v-if="credit > 0"
        class="raised pressable min-h-11 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap disabled:opacity-60"
        :busy="apply.isPending.value"
        :label="t('office.payment.applyCredit', { amount: format.money(Math.min(credit, order.payment.owedCents)) })"
        :busy-label="t('common.saving')"
        @click="applyCredit"
      />
    </div>
    <p v-if="applyFailed" class="mt-2 text-sm font-semibold text-problem" role="alert">{{ t('office.payment.failed') }}</p>
    <!-- Credit memos: only a delivered invoice is credited. -->
    <OrderCredits v-if="mayPay && order.status === 'delivered'" :order="order" :tools-in-bar="toolsInBar" />
    <RecordPaymentSheet
      v-if="!toolsInBar && mayPay && today"
      ref="sheet"
      :client-name="order.location.clientName"
      :owed="recording.owed.value"
      :loading="recording.loading.value"
      :today="today"
      :busy="recording.busy.value"
      :error="recording.failed.value"
      @save="save"
    />
  </section>
</template>
