<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { LocationMoney } from '@core/payments'

import { useFormat } from '@/shared/format'

/** What the location owes, and how much of it is overdue: shown only when the business lets its people see it. */
defineProps<{ money: LocationMoney }>()
const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <p class="tabular flex flex-wrap items-baseline gap-x-3 rounded-lg bg-well px-4 py-3" role="status">
    <span v-if="money.owedCents === 0" class="text-muted">{{ t('order.money.nothingOwed') }}</span>
    <template v-else>
      <span class="font-strong">{{ t('order.money.owed', { amount: format.money(money.owedCents) }) }}</span>
      <span v-if="money.overdueCents > 0" class="font-semibold text-problem">{{ t('order.money.overdueAmount', { amount: format.money(money.overdueCents) }) }}</span>
    </template>
  </p>
</template>
