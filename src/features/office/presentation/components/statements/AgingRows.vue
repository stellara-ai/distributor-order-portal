<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { useFormat } from '@/shared/format'
import { vListKeys } from '@/shared/listKeys'
import type { AgingReport } from '../../../model/payments'

/**
 * The Payments screen's Owed: what every client owes, overdue first, the whole business's at the
 * head. Each client opens its page, where its balance by age and its statements are.
 */
defineProps<{ report: AgingReport; linkOf: (clientId: string) => RouteLocationRaw; chosen?: string; /** On a desk, a row moved to by the keys opens beside the list. */ follow?: boolean }>()
const emit = defineEmits<{ open: [clientId: string] }>()
const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <div class="mb-3 flex flex-wrap items-baseline gap-x-3 px-1">
    <span class="tabular text-2xl font-strong">{{ format.money(report.totals.owedCents) }}</span>
    <span v-if="report.totals.overdueCents > 0" class="font-semibold text-problem">{{ t('office.clientMoney.overdue', { amount: format.money(report.totals.overdueCents) }) }}</span>
  </div>
  <ul v-list-keys="{ follow }" class="ui-card divide-y divide-line overflow-hidden rounded-lg">
    <li v-for="row in report.clients" :key="row.clientId" :class="row.clientId === chosen ? 'ui-chosen' : ''">
      <RouterLink :to="linkOf(row.clientId)" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap" @click="emit('open', row.clientId)">
        <span class="min-w-0 flex-1 font-semibold break-words">{{ row.clientName }}</span>
        <span class="flex shrink-0 flex-col items-end">
          <span class="tabular font-semibold">{{ format.money(row.owedCents) }}</span>
          <span v-if="row.overdueCents > 0" class="tabular text-sm font-semibold text-problem">{{ t('office.clientMoney.overdue', { amount: format.money(row.overdueCents) }) }}</span>
          <span v-if="row.creditCents > 0" class="tabular text-sm text-muted">{{ t('office.clientMoney.credit', { amount: format.money(row.creditCents) }) }}</span>
        </span>
      </RouterLink>
    </li>
  </ul>
</template>
