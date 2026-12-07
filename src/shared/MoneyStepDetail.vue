<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from './format'
import { useMoneyOpener } from './moneyOpener'
import { isMemoStep, type MoneyMemoLine, type MoneyStep, type ReversalKind } from './orderHistory'

/**
 * Under a money step in the history: the payment (its share on this invoice, how it came, what the
 * invoice still owed after it; taken off, why) or the credit memo (its lines and note; voided, why).
 * Each opens what it is about where the screen offers it: the office opens the payment's page and
 * the memo's Credit sheet; the customer reads them as words.
 */
const props = defineProps<{ step: MoneyStep; voided?: boolean }>()
const { t } = useI18n()
const format = useFormat()
const opener = useMoneyOpener()
const sep = computed(() => t('order.summary.separator'))

const methodWords: Record<string, () => string> = {
  check: () => t('order.timeline.methods.check'),
  bank_transfer: () => t('order.timeline.methods.bank_transfer'),
  zelle: () => t('order.timeline.methods.zelle'),
  cash: () => t('order.timeline.methods.cash'),
  card: () => t('order.timeline.methods.card'),
  other: () => t('order.timeline.methods.other'),
  opening_balance: () => t('order.timeline.methods.opening_balance'),
}
const takenOffWords: Record<ReversalKind, () => string> = {
  bounced: () => t('order.timeline.takenOff.bounced'),
  mistake: () => t('order.timeline.takenOff.mistake'),
  moved: () => t('order.timeline.takenOff.moved'),
  void: () => t('order.timeline.takenOff.void'),
  revision: () => t('order.timeline.takenOff.revision'),
  credit_memo: () => t('order.timeline.takenOff.credit_memo'),
}
const reasonWords: Record<MoneyMemoLine['reason'], () => string> = {
  short: () => t('order.timeline.creditReasons.short'),
  damaged: () => t('order.timeline.creditReasons.damaged'),
  refused: () => t('order.timeline.creditReasons.refused'),
  price: () => t('order.timeline.creditReasons.price'),
}

/** "$500.00 · Check 1234", "−$384.00 · CM-1": what the link says. */
const label = computed(() => {
  const { step } = props
  if (isMemoStep(step)) return t('order.timeline.memoOf', { number: step.number, amount: format.money(-step.amountCents) })
  const method = (methodWords[step.method] ?? methodWords.other!)()
  return t('order.timeline.paymentOf', { amount: format.money(step.kind ? -step.amountCents : step.amountCents), method: step.reference ? t('order.timeline.methodNumbered', { method, reference: step.reference }) : method })
})
const open = computed(() => {
  const { step } = props
  if (isMemoStep(step)) return opener.memo ? () => opener.memo?.(step.memo, step.invoiceId) : undefined
  return opener.payment ? () => opener.payment?.(step.payment) : undefined
})
/** Below the link: what the invoice still owed, why it was taken off, the memo's lines, note and why voided. */
const notes = computed(() => {
  const { step } = props
  if (isMemoStep(step)) {
    const lines = props.voided
      ? []
      : (step.lines ?? []).map((line) => {
          const said = { quantity: format.quantity(line.quantity), unit: line.unit, name: line.description, reason: reasonWords[line.reason]() }
          return line.unit ? t('order.timeline.memoLine', said) : t('order.timeline.memoLineNoUnit', said)
        })
    return [...lines, ...(step.note && !props.voided ? [t('order.timeline.noteSaid', { note: step.note })] : []), ...(props.voided && step.reason ? [t('order.timeline.reason', { reason: step.reason })] : [])]
  }
  if (step.kind) {
    const why = takenOffWords[step.kind]()
    // The office's own words follow a bounce, a mistake or a move; the rest are said by the kind alone.
    return [step.reason && (step.kind === 'bounced' || step.kind === 'mistake' || step.kind === 'moved') ? `${why}${sep.value}${step.reason}` : why]
  }
  return step.owedAfterCents ? [t('order.timeline.stillOwed', { amount: format.money(step.owedAfterCents) })] : []
})
</script>

<template>
  <p class="flex flex-wrap items-center gap-x-2">
    <button v-if="open" type="button" class="pressable -mx-1 inline-flex min-h-11 items-center rounded-lg px-1 font-semibold text-brand-text underline underline-offset-2 active:bg-tap" @click="open">
      <span class="tabular">{{ label }}</span>
    </button>
    <span v-else class="tabular font-semibold">{{ label }}</span>
    <span class="text-xs text-muted">{{ t('order.timeline.onInvoice', { number: step.invoice }) }}</span>
  </p>
  <ul v-if="notes.length > 0" class="mt-1 space-y-0.5">
    <li v-for="(note, at) in notes" :key="at" class="[overflow-wrap:anywhere]">{{ note }}</li>
  </ul>
</template>
