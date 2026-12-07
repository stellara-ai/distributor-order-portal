<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { InvoiceStanding } from '@core/payments'

import { useFormat } from '@/shared/format'

/** Where an order's invoice stands with money, for its location's people: Paid, due, or overdue, and what is still owed when part was paid. */
const props = defineProps<{ standing: InvoiceStanding }>()
const { t } = useI18n()
const format = useFormat()

const words = computed(() => {
  const { status, owedCents, dueOn, daysOverdue } = props.standing
  if (status === 'paid') return t('order.money.paid')
  const when = daysOverdue > 0 ? t('order.money.overdue', { date: format.day(dueOn) }) : t('order.money.due', { date: format.day(dueOn) })
  return status === 'partly_paid' ? `${when}${t('order.summary.separator')}${t('order.money.partOwed', { amount: format.money(owedCents) })}` : when
})
</script>

<template>
  <p class="text-right text-sm" :class="standing.status === 'paid' ? 'text-muted' : standing.daysOverdue > 0 ? 'font-semibold text-problem' : ''">{{ words }}</p>
</template>
