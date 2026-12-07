<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { RefusedError } from '@core/orderInput'

import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useFormat } from '@/shared/format'
import { useRegion } from '@/shared/region'
import { useApplyCredit, useOwedInvoicesQuery, usePaymentsQuery, useReverseApplication, useReversePayment } from '../../data/queries'
import type { ReverseKind } from '../../model/payments'
import MovePaymentSheet from '../components/MovePaymentSheet.vue'
import PaymentBody from '../components/statements/PaymentBody.vue'
import ReversePaymentSheet from '../components/ReversePaymentSheet.vue'
import OfficeLayout from './OfficeLayout.vue'

/**
 * One payment on a page of its own (payments-spec.md, section 10): its amount, day, method and
 * reference, who recorded it, each invoice it paid with Move, the credit left, and Reverse at the
 * foot. Every change goes through the payments use cases an agent calls too. Back to where it was
 * opened from: an order, a statement or the Payments screen.
 */
const props = defineProps<{ paymentId: string }>()
const { t } = useI18n()
const route = useRoute()
const format = useFormat()

const found = usePaymentsQuery(computed(() => ({ paymentId: props.paymentId })))
const { region, retry } = useRegion(found)
const payment = computed(() => found.data.value?.[0])
const from = computed(() => (typeof route.query.order === 'string' ? route.query.order : undefined))
const statement = computed(() => (typeof route.query.statement === 'string' ? route.query.statement : undefined))
/** Back to the order or statement it was opened from, or to the Payments screen with it chosen. */
const back = computed(() =>
  from.value
    ? { name: 'office-order', params: { reference: from.value } }
    : statement.value
      ? { name: 'office-statement', params: { statementId: statement.value } }
      : route.query.from === 'payments'
        ? { name: 'office-payments', query: { view: 'payments', open: props.paymentId } }
        : { name: 'office-all' },
)
const live = computed(() => payment.value !== undefined && payment.value.reversed === undefined)
const about = computed(() => (payment.value ? `${format.money(payment.value.amountCents)}${t('order.summary.separator')}${payment.value.clientName}` : undefined))

const reverseSheet = useTemplateRef('reverseSheet')
const reversing = useReversePayment()
const reverseFailed = ref<string>()
async function reverseIt(kind: ReverseKind, reason: string) {
  reverseFailed.value = undefined
  try {
    await reversing.mutateAsync({ paymentId: props.paymentId, kind, reason })
    reverseSheet.value?.close()
  } catch (error) {
    reverseFailed.value = problemOf(error)
  }
}

/** Move: the application comes off its invoice, then the client's credit pays the invoice picked. */
const moveSheet = useTemplateRef('moveSheet')
const moving = ref<{ id: string; invoiceId: string; label: string; amountCents: number }>()
const owed = useOwedInvoicesQuery(computed(() => (moving.value ? payment.value?.clientId : undefined)))
const takeOff = useReverseApplication()
const apply = useApplyCredit()
const moveFailed = ref<string>()
function startMove(application: { id: string; invoiceId: string; invoiceNumber: string; appliedCents: number }) {
  moving.value = { id: application.id, invoiceId: application.invoiceId, amountCents: application.appliedCents, label: t('office.payment.moveAbout', { amount: format.money(application.appliedCents), number: application.invoiceNumber }) }
  moveFailed.value = undefined
  moveSheet.value?.open()
}
async function moveTo(invoiceId: string) {
  const asked = moving.value
  const client = payment.value?.clientId
  const target = owed.data.value?.invoices.find((invoice) => invoice.id === invoiceId)
  if (!asked || !client || !target) return
  const number = target.number
  moveFailed.value = undefined
  try {
    await takeOff.mutateAsync({ applicationId: asked.id, reason: t('office.payment.movedTo', { number }) })
    // Only what was moved, as much as the invoice picked owes; any more stays credit.
    await apply.mutateAsync({ clientId: client, invoiceId, requestId: crypto.randomUUID(), amountCents: Math.min(asked.amountCents, target.owedCents) })
    moveSheet.value?.close()
  } catch (error) {
    moveFailed.value = problemOf(error)
  }
}

function problemOf(error: unknown): string {
  if (error instanceof RefusedError && error.refusal === 'not_allowed') return t('common.notAllowed')
  if (error instanceof RefusedError && error.refusal === 'stale') return t('office.payment.stale')
  return t('office.payment.failed')
}
</script>

<template>
  <OfficeLayout :title="t('office.payment.title')" :back="back">
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
      <AsyncRegion :region="region" shape="detail" @retry="retry">
        <p v-if="!payment" class="py-10 text-center text-muted">{{ t('office.payment.notFound') }}</p>
        <PaymentBody v-else :payment="payment" :actions="live" @move="startMove" @reverse="reverseSheet?.open()" />
      </AsyncRegion>
    </div>
    <ReversePaymentSheet ref="reverseSheet" :about="about" :busy="reversing.isPending.value" :error="reverseFailed" @reverse="reverseIt" />
    <MovePaymentSheet
      ref="moveSheet"
      :about="moving?.label ?? ''"
      :leaving="moving?.invoiceId"
      :invoices="owed.data.value?.invoices ?? []"
      :loading="owed.isPending.value"
      :busy="takeOff.isPending.value || apply.isPending.value"
      :error="moveFailed"
      @move="moveTo"
    />
  </OfficeLayout>
</template>
