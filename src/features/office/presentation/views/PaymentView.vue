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
import { useMethodWords } from '../components/methodWords'
import MovePaymentSheet from '../components/MovePaymentSheet.vue'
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
const methodWord = useMethodWords()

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
const how = computed(() => (payment.value ? [methodWord(payment.value.method), payment.value.reference].filter(Boolean).join(' ') : ''))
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
        <article v-else class="ui-card rounded-lg p-4 desk:p-5">
          <p class="tabular text-3xl font-strong" :class="payment.reversed ? 'text-muted line-through' : ''">{{ format.money(payment.amountCents) }}</p>
          <p class="mt-1 [overflow-wrap:anywhere]">{{ payment.clientName }}</p>
          <p class="text-muted">{{ how }}{{ t('order.summary.separator') }}{{ format.dayOfMonth(payment.receivedOn) }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('office.payment.recordedBy', { name: payment.recordedBy ?? t('office.payment.someone'), at: format.dateTime(payment.recordedAt) }) }}</p>
          <p v-if="payment.reversed" class="mt-3 rounded-lg bg-problem-tint px-3 py-2 font-semibold text-problem">
            {{ t('office.payment.reversedOn', { at: format.dateTime(payment.reversed.at), reason: payment.reversed.reason }) }}
          </p>

          <p class="quiet-label mt-4">{{ t('office.payment.applied') }}</p>
          <p v-if="payment.applications.length === 0" class="py-2 text-muted">{{ t('office.payment.noneApplied') }}</p>
          <ul v-else class="mt-1">
            <li v-for="application in payment.applications" :key="application.id" class="flex min-h-12 items-center gap-3 border-b border-line py-1 last:border-b-0">
              <span class="min-w-0 flex-1 font-semibold">{{ t('office.invoiceShort', { number: application.invoiceNumber }) }}</span>
              <span class="tabular" :class="application.appliedCents === 0 ? 'text-muted line-through' : ''">{{ format.money(application.amountCents) }}</span>
              <button v-if="live && application.appliedCents > 0" type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-brand-text active:bg-tap" @click="startMove(application)">
                {{ t('office.payment.move') }}
              </button>
            </li>
          </ul>
          <p v-if="live && payment.creditCents > 0" class="mt-3 font-semibold">{{ t('office.payment.creditLeft', { amount: format.money(payment.creditCents) }) }}</p>
          <button v-if="live" type="button" class="pressable mt-4 min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint" @click="reverseSheet?.open()">
            {{ t('office.payment.reverse') }}
          </button>
        </article>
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
