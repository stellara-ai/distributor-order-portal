<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import BarTools, { type BarTool } from '@/shared/BarTools.vue'
import { useClientBalanceQuery, useOfficeSessionQuery } from '../../data/queries'
import RecordPaymentSheet from '../components/RecordPaymentSheet.vue'
import StatementForSheet from '../components/statements/StatementForSheet.vue'
import ClientAccount from './ClientAccount.vue'
import OfficeLayout from './OfficeLayout.vue'
import { usePrepareFor } from './usePrepareFor'
import { useRecordPayment } from './useRecordPayment'
import ActionFind from './ActionFind.vue'
import ActionSearch from './ActionSearch.vue'

/**
 * One client's money, a page of its own under Payments (owner, 2026-12-07): what a client row of Owed
 * opens on a phone, and Open on a desk. For whoever keeps payments, whether or not they keep clients.
 * Record payment leads; Prepare statement is under Actions, both for this client.
 */
const props = defineProps<{ clientId: string }>()
const { t } = useI18n()
const balance = useClientBalanceQuery(computed(() => props.clientId))
const session = useOfficeSessionQuery()
const forSheet = useTemplateRef('forSheet')
const preparing = usePrepareFor(() => forSheet.value)
const recording = useRecordPayment()
const paySheet = useTemplateRef('paySheet')

const title = computed(() => balance.data.value?.clientName ?? t('office.payments.title'))
const lead = computed<BarTool>(() => ({ key: 'pay', priority: 0, icon: 'cash', word: t('barWords.pay'), label: t('office.payment.record'), ...(balance.data.value ? {} : { state: 'off' as const, why: t('common.loading') }) }))
const tools = computed<BarTool[]>(() => [{ key: 'prepare', priority: 1, icon: 'receipt', word: t('barWords.statement'), label: t('office.statement.prepare') }])

function use(key: string) {
  if (key === 'pay' && balance.data.value) {
    recording.start(props.clientId, balance.data.value.clientName, undefined, true)
    paySheet.value?.open('all')
  } else if (key === 'prepare' && balance.data.value && !preparing.working.value) void preparing.start(props.clientId, balance.data.value.clientName)
}
async function savePayment(payment: Parameters<typeof recording.save>[0]) {
  if (await recording.save(payment)) paySheet.value?.close()
}
</script>

<template>
  <OfficeLayout :title="title" toolbar :back="{ name: 'office-payments', query: { view: 'owed', open: clientId } }">
    <template #actions>
      <BarTools :lead="lead" :tools="tools" :title="title" @use="use">
        <template #search="{ close }"><ActionSearch @done="close" /></template>
        <template #beside><ActionFind /></template>
      </BarTools>
    </template>
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
      <p v-if="preparing.working.value && !preparing.target.value" class="mb-3 text-sm text-muted" role="status">{{ t('office.statement.preparing') }}</p>
      <p v-else-if="!preparing.target.value && preparing.said.value" class="mb-3 text-sm font-semibold text-problem" role="alert">{{ preparing.said.value }}</p>
      <ClientAccount :client-id="clientId" />
    </div>
    <StatementForSheet ref="forSheet" :target="preparing.target.value" :busy="preparing.busy.value" :error="preparing.said.value" @pick="preparing.choose" @close="preparing.closed" />
    <RecordPaymentSheet
      v-if="session.data.value"
      ref="paySheet"
      :client-name="recording.client.value?.name ?? ''"
      :owed="recording.owed.value"
      :statements="recording.statements.value"
      :statement-id="recording.statementId.value"
      :statement-invoices="recording.statementInvoices.value"
      @statement="recording.choose"
      :loading="recording.loading.value"
      :today="session.data.value.today"
      :busy="recording.busy.value"
      :error="recording.failed.value"
      @save="savePayment"
    />
  </OfficeLayout>
</template>
