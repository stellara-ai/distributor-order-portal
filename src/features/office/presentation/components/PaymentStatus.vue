<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import type { InvoicePayment } from '../../model/payments'

/**
 * Where an invoice stands with money, everywhere the invoice shows: "Paid Dec 3", "Owes $120.00 · due
 * Dec 30", or "Owes $120.00 · 12 days overdue" in the problem color. Short, for a row: "Paid",
 * "Owes $120.00", "Overdue $120.00".
 */
const props = defineProps<{ payment: InvoicePayment; short?: boolean }>()
const { t } = useI18n()
const format = useFormat()

const overdue = computed(() => props.payment.daysOverdue > 0)
const words = computed(() => {
  const { status, owedCents, lastPaidOn, dueOn, daysOverdue } = props.payment
  const amount = format.money(owedCents)
  if (status === 'paid') return props.short || !lastPaidOn ? t('office.payment.paid') : t('office.payment.paidOn', { date: format.dayOfMonth(lastPaidOn) })
  if (props.short) return overdue.value ? t('office.payment.overdueShort', { amount }) : t('office.payment.owes', { amount })
  const when = overdue.value ? t('office.payment.daysOverdue', { n: daysOverdue }, daysOverdue) : t('office.payment.due', { date: format.dayOfMonth(dueOn) })
  return `${t('office.payment.owes', { amount })}${t('order.summary.separator')}${when}`
})
</script>

<template>
  <span class="tabular" :class="payment.status === 'paid' ? 'text-muted' : overdue ? 'font-semibold text-problem' : ''">{{ words }}</span>
</template>
