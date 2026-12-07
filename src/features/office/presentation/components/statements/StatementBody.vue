<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import type { CreditReason } from '@core/creditMemos'
import { statementNumber } from '@core/statements'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { StatementDetail } from '../../../model/payments'
import { stageOf, useStatementStage } from './statementWords'

/**
 * A statement as the office reads it (payments-spec.md, section 10): what it asks for and where it
 * stands, why its last send failed, who it went to and when, its PDF and spreadsheet, its invoices by
 * location as they stood when it was prepared, and the payments that answered it.
 */
const props = defineProps<{ statement: StatementDetail; paymentLink: (id: string) => RouteLocationRaw }>()
const { t } = useI18n()
const format = useFormat()
const stage = useStatementStage()
const now = computed(() => stageOf(props.statement))
const sep = computed(() => t('order.summary.separator'))
/** The latest send first; each address once a send. */
const sends = computed(() => [...props.statement.sends].sort((a, b) => b.round - a.round || a.to.localeCompare(b.to)))
const sendWord = (status: StatementDetail['sends'][number]['status']) =>
  status === 'sent' ? t('office.statement.stage.sent') : status === 'failed' ? t('office.statement.stage.failed') : t('office.statement.sending')
const reasonWords: Record<CreditReason, () => string> = {
  short: () => t('office.credit.reason.short'),
  damaged: () => t('office.credit.reason.damaged'),
  refused: () => t('office.credit.reason.refused'),
  price: () => t('office.credit.reason.price'),
}
const reasonsOf = (reasons: readonly CreditReason[]) => reasons.map((reason) => reasonWords[reason]()).join(', ')
const fileRow = 'pressable flex min-h-12 items-center gap-3 px-3 text-left font-semibold text-brand-text hover:bg-well active:bg-tap'
</script>

<template>
  <article class="ui-card rounded-lg p-4 desk:p-5">
    <p class="font-semibold">{{ statementNumber(statement.number) }}<span class="font-normal text-muted">{{ sep }}{{ t('office.statement.asOf', { date: format.dayOfMonth(statement.asOf) }) }}</span></p>
    <p class="mt-1 [overflow-wrap:anywhere]">{{ statement.clientName }}</p>
    <p v-if="statement.locationName" class="text-muted [overflow-wrap:anywhere]">{{ statement.locationName }}</p>
    <p class="tabular mt-3 text-3xl font-strong" :class="statement.status === 'canceled' ? 'text-muted line-through' : ''">{{ format.money(statement.totals.dueCents) }}</p>
    <p class="text-sm text-muted">
      <span v-if="statement.totals.overdueCents > 0" class="font-semibold text-problem">{{ t('office.clientMoney.overdue', { amount: format.money(statement.totals.overdueCents) }) }}</span>
      <template v-if="statement.totals.creditCents > 0">{{ statement.totals.overdueCents > 0 ? sep : '' }}{{ t('office.statement.lessCredit', { amount: format.money(statement.totals.creditCents) }) }}</template>
    </p>
    <p class="mt-2 font-semibold" :class="stage.tone(now)" role="status">{{ stage.word(now) }}</p>
    <p v-if="statement.failure" class="mt-2 rounded-lg bg-problem-tint px-3 py-2 text-sm font-semibold text-problem [overflow-wrap:anywhere]">{{ t('office.statement.failedBecause', { why: statement.failure }) }}</p>
    <p v-if="statement.cancelReason" class="mt-2 text-sm text-muted [overflow-wrap:anywhere]">{{ t('office.statement.canceledBecause', { why: statement.cancelReason }) }}</p>
    <p class="mt-2 text-sm text-muted">{{ t('office.statement.preparedBy', { name: statement.preparedBy ?? t('office.statement.theClock'), at: format.dateTime(statement.preparedAt) }) }}</p>
  </article>

  <template v-if="sends.length > 0">
    <h2 class="quiet-label mt-6 mb-2">{{ t('office.statement.sentTo') }}</h2>
    <ul class="ui-card divide-y divide-line overflow-hidden rounded-lg">
      <li v-for="send in sends" :key="`${send.round}-${send.to}`" class="flex min-h-12 items-center gap-3 px-3 py-2">
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ send.to }}</span>
        <span class="shrink-0 text-right text-sm">
          <span class="block font-semibold" :class="send.status === 'failed' ? 'text-problem' : send.status === 'sent' ? 'text-ok' : 'text-muted'">{{ sendWord(send.status) }}</span>
          <span class="block text-muted">{{ format.dateTime(send.at) }}</span>
        </span>
      </li>
    </ul>
  </template>

  <template v-if="statement.files">
    <h2 class="quiet-label mt-6 mb-2">{{ t('office.statement.files') }}</h2>
    <div class="ui-card flex flex-col divide-y divide-line overflow-hidden rounded-lg">
      <a :href="statement.files.pdf" target="_blank" rel="noopener" :class="fileRow"><AppIcon name="receipt" :size="20" />{{ t('office.statement.pdf') }}</a>
      <a v-if="statement.files.sheet" :href="statement.files.sheet" target="_blank" rel="noopener" :class="fileRow"><AppIcon name="download" :size="20" />{{ t('office.statement.sheet') }}</a>
    </div>
  </template>

  <section v-for="section in statement.sections" :key="section.locationId" class="mt-6">
    <h2 class="mb-2 flex items-baseline gap-3">
      <span class="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{{ section.locationName }}</span>
      <span class="tabular shrink-0 font-semibold">{{ format.money(section.owedCents) }}</span>
    </h2>
    <ul class="ui-card divide-y divide-line overflow-hidden rounded-lg">
      <template v-for="line in section.lines" :key="line.invoiceId">
        <li class="flex min-h-14 items-center gap-3 px-3 py-2">
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">{{ t('office.invoiceShort', { number: line.number }) }}</span>
            <span class="block text-sm text-muted">{{ format.dayOfMonth(line.date) }}{{ sep }}{{ t('office.payment.due', { date: format.dayOfMonth(line.dueOn) }) }}</span>
          </span>
          <span class="flex shrink-0 flex-col items-end">
            <span class="tabular font-semibold">{{ format.money(line.owedCents) }}</span>
            <span v-if="line.daysOverdue > 0" class="text-sm font-semibold text-problem">{{ t('office.payment.daysOverdue', { n: line.daysOverdue }, line.daysOverdue) }}</span>
            <span v-else-if="line.paidCents > 0 || line.credits" class="tabular text-sm text-muted">{{ t('office.statement.ofTotal', { amount: format.money(line.totalCents) }) }}</span>
          </span>
        </li>
        <!-- Each credit memo under its invoice, as the PDF lists it: what it took off the total. -->
        <li v-for="credit in line.credits ?? []" :key="credit.number" class="flex min-h-12 items-center gap-3 py-2 pr-3 pl-6 text-sm text-muted">
          <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ t('office.statement.creditMemo', { number: credit.number }) }}{{ sep }}{{ format.dayOfMonth(credit.date) }}{{ sep }}{{ reasonsOf(credit.reasons) }}</span>
          <span class="tabular shrink-0">{{ format.money(-credit.cents) }}</span>
        </li>
      </template>
    </ul>
  </section>

  <h2 class="quiet-label mt-6 mb-2">{{ t('office.statement.payments') }}</h2>
  <p v-if="statement.payments.length === 0" class="text-muted">{{ t('office.statement.noPayments') }}</p>
  <ul v-else class="ui-card divide-y divide-line overflow-hidden rounded-lg">
    <li v-for="payment in statement.payments" :key="payment.id">
      <RouterLink :to="paymentLink(payment.id)" class="pressable flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-well active:bg-tap">
        <span class="min-w-0 flex-1">{{ format.dayOfMonth(payment.receivedOn) }}<template v-if="payment.reference">{{ sep }}{{ payment.reference }}</template></span>
        <span class="tabular shrink-0 font-semibold">{{ format.money(payment.amountCents) }}</span>
        <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
      </RouterLink>
    </li>
  </ul>
</template>
