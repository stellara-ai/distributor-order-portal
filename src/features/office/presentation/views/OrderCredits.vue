<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CreditMemo, CreditReason } from '@core/creditMemos'

import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import CreditMemoSheet from '../components/credits/CreditMemoSheet.vue'
import VoidCreditMemoSheet from '../components/credits/VoidCreditMemoSheet.vue'
import { useCreditMemo } from './useCreditMemo'

/**
 * Under a delivered order's invoice, its credit memos for whoever keeps payments: each with what it
 * credited and why, Void on those in force, and on a desk the Credit memo button (a phone has it in
 * Actions). After one is issued, it says what became the customer's credit.
 */
const props = defineProps<{
  order: OfficeOrder & { payment: NonNullable<OfficeOrder['payment']> }
  /** Credit memo is in the phone's Actions sheet, not here. */
  toolsInBar?: boolean
}>()
const { t } = useI18n()
const format = useFormat()
const credit = useCreditMemo()
credit.invoiceId.value = props.order.payment.invoiceId

const memos = computed(() => (credit.invoice.value?.invoiceId === props.order.payment.invoiceId ? credit.invoice.value.memos : []))
const about = computed(() => `${props.order.location.name}${t('order.summary.separator')}${t('office.invoiceShort', { number: credit.invoice.value?.number ?? '' })}`)
const issued = ref<{ number: string; returnedCents: number }>()

const sheet = useTemplateRef('sheet')
function start() {
  issued.value = undefined
  credit.start(props.order.payment.invoiceId)
  sheet.value?.open()
}
async function issue(asked: Parameters<typeof credit.save>[0]) {
  const done = await credit.save(asked)
  if (!done) return
  issued.value = done
  sheet.value?.close()
}

const voidSheet = useTemplateRef('voidSheet')
const voiding = ref<CreditMemo>()
function askVoid(memo: CreditMemo) {
  voiding.value = memo
  voidSheet.value?.open()
}
async function voidIt(reason: string) {
  if (voiding.value && (await credit.voidIt(voiding.value.id, reason))) voidSheet.value?.close()
}

const reasonWords: Record<CreditReason, () => string> = {
  short: () => t('office.credit.reason.short'),
  damaged: () => t('office.credit.reason.damaged'),
  refused: () => t('office.credit.reason.refused'),
  price: () => t('office.credit.reason.price'),
}
/** "8 × 40 LB CASE, APPLE GRANNY SMITH (Short)": how many of what, and why. */
const linesOf = (memo: CreditMemo) =>
  memo.lines
    .map((line) => {
      const said = { quantity: format.quantity(line.quantity), unit: line.unit, name: line.description, reason: reasonWords[line.reason]() }
      return line.unit ? t('office.credit.memoLine', said) : t('office.credit.memoLineNoUnit', said)
    })
    .join(t('order.summary.separator'))
defineExpose({ start })
</script>

<template>
  <div v-if="memos.length > 0 || !toolsInBar || issued" class="mt-2">
    <p v-if="memos.length > 0" class="quiet-label mt-2">{{ t('office.credit.heading') }}</p>
    <ul v-if="memos.length > 0">
      <li v-for="memo in memos" :key="memo.id" class="flex items-start gap-2 py-1 text-sm">
        <span class="min-w-0 flex-1">
          <span class="block" :class="memo.status === 'void' ? 'text-muted line-through' : ''">
            <span class="font-semibold">{{ memo.number }}</span>
            <span class="tabular">{{ t('order.summary.separator') }}{{ format.money(-memo.totalCents) }}</span>
            {{ t('order.summary.separator') }}{{ format.dayOfMonth(memo.issuedAt.slice(0, 10)) }}
          </span>
          <span class="block text-muted [overflow-wrap:anywhere]">{{ linesOf(memo) }}</span>
          <span v-if="memo.memo" class="block text-muted [overflow-wrap:anywhere]">{{ t('office.credit.noteSaid', { note: memo.memo }) }}</span>
          <span v-if="memo.status === 'void'" class="block text-problem">{{ t('office.credit.voided', { reason: memo.voidReason ?? '' }) }}</span>
        </span>
        <button
          v-if="memo.status === 'issued'"
          type="button"
          class="pressable min-h-11 shrink-0 rounded-lg px-2 font-semibold text-problem active:bg-tap"
          :aria-label="t('office.credit.voidNumber', { number: memo.number })"
          @click="askVoid(memo)"
        >
          {{ t('office.credit.void') }}
        </button>
      </li>
    </ul>
    <p v-if="issued" class="mt-1 text-sm font-semibold" role="status">
      {{ issued.returnedCents > 0 ? t('office.credit.issuedCredit', { number: issued.number, amount: format.money(issued.returnedCents) }) : t('office.credit.issued', { number: issued.number }) }}
    </p>
    <button v-if="!toolsInBar" type="button" class="raised pressable mt-2 min-h-11 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap" @click="start">
      {{ t('office.credit.start') }}
    </button>
  </div>
  <CreditMemoSheet
    ref="sheet"
    :invoice="credit.invoice.value"
    :loading="credit.loading.value"
    :busy="credit.busy.value"
    :error="credit.failed.value"
    :about="about"
    :owed-cents="order.payment.owedCents"
    @issue="issue"
  />
  <VoidCreditMemoSheet
    ref="voidSheet"
    :about="voiding ? `${voiding.number}${t('order.summary.separator')}${format.money(voiding.totalCents)}` : undefined"
    :busy="credit.voidBusy.value"
    :error="credit.voidFailed.value"
    @void="voidIt"
  />
</template>
