<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { statementNumber } from '@core/statements'

import { useFormat } from '@/shared/format'
import { vListKeys } from '@/shared/listKeys'
import type { StatementRecord } from '../../../model/payments'
import { stageOf, useStatementStage } from './statementWords'

/**
 * Statements as rows, the same on the Payments screen and on a client's page: its number and client
 * (and location, when it is one location's), the day it is as of and how many invoices, what it asks
 * for and where it stands. The row last opened looks chosen.
 */
defineProps<{ statements: StatementRecord[]; linkOf: (id: string) => RouteLocationRaw; chosen?: string; /** On a desk, a row moved to by the keys opens beside the list. */ follow?: boolean; /** On a client's page the client goes without saying. */ oneClient?: boolean }>()
const emit = defineEmits<{ open: [id: string] }>()
const { t } = useI18n()
const format = useFormat()
const stage = useStatementStage()
</script>

<template>
  <ul v-list-keys="{ follow }" class="ui-card divide-y divide-line overflow-hidden rounded-lg">
    <li v-for="statement in statements" :key="statement.id" :class="statement.id === chosen ? 'ui-chosen' : ''">
      <RouterLink :to="linkOf(statement.id)" class="pressable flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap" @click="emit('open', statement.id)">
        <span class="min-w-0 flex-1">
          <span class="block font-semibold [overflow-wrap:anywhere]">
            {{ statementNumber(statement.number) }}<template v-if="!oneClient">{{ t('order.summary.separator') }}{{ statement.clientName }}</template>
          </span>
          <span v-if="statement.locationName" class="block text-sm [overflow-wrap:anywhere]">{{ statement.locationName }}</span>
          <span class="block text-sm text-muted">{{ t('office.statement.asOfCount', { date: format.dayOfMonth(statement.asOf), n: statement.invoiceCount }, statement.invoiceCount) }}</span>
        </span>
        <span class="flex shrink-0 flex-col items-end">
          <span class="tabular font-semibold" :class="statement.status === 'canceled' ? 'text-muted line-through' : ''">{{ format.money(statement.totals.dueCents) }}</span>
          <span class="text-sm font-semibold" :class="stage.tone(stageOf(statement))">{{ stage.word(stageOf(statement)) }}</span>
        </span>
      </RouterLink>
    </li>
  </ul>
</template>
