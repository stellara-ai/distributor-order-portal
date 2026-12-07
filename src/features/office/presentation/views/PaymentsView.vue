<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { parseMoney } from '@core/money'
import { statementNumber } from '@core/statements'

import AsyncRegion from '@/shared/AsyncRegion.vue'
import BarTools, { type BarTool } from '@/shared/BarTools.vue'
import { useFormat } from '@/shared/format'
import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'
import { useRegion } from '@/shared/region'
import { useAgingQuery, useClientsQuery, useOfficeSessionQuery, usePaymentsQuery, useStatementsQuery } from '../../data/queries'
import ClientPicker, { type PickableClient } from '../components/ClientPicker.vue'
import RecordPaymentSheet from '../components/RecordPaymentSheet.vue'
import AgingRows from '../components/statements/AgingRows.vue'
import PaymentRows from '../components/statements/PaymentRows.vue'
import PaymentsFindDrawer, { type FoundMoney } from '../components/statements/PaymentsFindDrawer.vue'
import StatementRows from '../components/statements/StatementRows.vue'
import { stageOf, useStatementStage } from '../components/statements/statementWords'
import OfficeLayout from './OfficeLayout.vue'
import { usePrepareStatement } from './usePrepareStatement'
import { useRecordPayment } from './useRecordPayment'

/**
 * Office → Payments (payments-spec.md, section 10): Owed (every client owing, overdue first),
 * Statements (drafts first, then the newest) and Payments (newest first), the view in the address.
 * Record payment leads, in its place; under Actions, Search (client, statement, invoice or check
 * number, amount) and Prepare statement. Both pick the client first.
 */
type View = 'owed' | 'statements' | 'payments'
const views: View[] = ['owed', 'statements', 'payments']
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const format = useFormat()
const stage = useStatementStage()

const view = computed<View>({
  get: () => (views.includes(route.query.view as View) ? (route.query.view as View) : 'owed'),
  set: (next) => void router.replace({ query: { view: next } }),
})
const slides = ref(false)
function choose(next: View, event: MouseEvent) {
  slides.value = event.detail > 0
  view.value = next
}
const viewWord: Record<View, () => string> = {
  owed: () => t('office.payments.owed'),
  statements: () => t('office.payments.statements'),
  payments: () => t('office.payments.payments'),
}
/** The row last opened, from the address the way back gives. */
const chosen = computed(() => (typeof route.query.open === 'string' ? route.query.open : undefined))

const aging = useAgingQuery()
const statements = useStatementsQuery(ref({}))
const payments = usePaymentsQuery(ref({}))
const regions = { owed: useRegion(aging), statements: useRegion(statements), payments: useRegion(payments) }
const region = computed(() => regions[view.value].region.value)
const retry = () => regions[view.value].retry()

const clientLink = (clientId: string) => ({ name: 'office-client', params: { clientId } })
const statementLink = (statementId: string) => ({ name: 'office-statement', params: { statementId } })
const paymentLink = (paymentId: string) => ({ name: 'office-payment', params: { paymentId }, query: { from: 'payments' } })

// Search: what the screen has read, and older payments by their exact check number.
const findDrawer = useTemplateRef('findDrawer')
const words = ref('')
const typed = computed(() => words.value.trim().toLocaleLowerCase())
const byReference = usePaymentsQuery(computed(() => (typed.value.length >= 2 ? { reference: words.value.trim(), limit: 20 } : undefined)))
const typedCents = computed(() => {
  try {
    return parseMoney(typed.value.replace('$', ''))
  } catch {
    return undefined
  }
})
const found = computed<FoundMoney[]>(() => {
  const q = typed.value
  if (!q) return []
  const has = (text: string | undefined) => text?.toLocaleLowerCase().includes(q) ?? false
  const sep = t('order.summary.separator')
  const clients = (aging.data.value?.clients ?? [])
    .filter((row) => has(row.clientName))
    .map((row) => ({ key: `c-${row.clientId}`, title: row.clientName, detail: t('office.clientMoney.owes', { amount: format.money(row.owedCents) }), to: clientLink(row.clientId) }))
  const sheets = (statements.data.value ?? [])
    .filter((statement) => has(statementNumber(statement.number)) || has(String(statement.number)) || has(statement.clientName) || statement.totals.dueCents === typedCents.value)
    .map((statement) => ({
      key: `s-${statement.id}`,
      title: `${statementNumber(statement.number)}${sep}${statement.clientName}`,
      detail: stage.word(stageOf(statement)),
      amount: format.money(statement.totals.dueCents),
      to: statementLink(statement.id),
    }))
  const seen = new Set<string>()
  const paid = [...(byReference.data.value ?? []), ...(payments.data.value ?? [])]
    .filter((payment) => !seen.has(payment.id) && seen.add(payment.id))
    .filter((payment) => has(payment.reference) || has(payment.clientName) || payment.amountCents === typedCents.value || payment.applications.some((each) => each.invoiceNumber === q))
    .map((payment) => ({
      key: `p-${payment.id}`,
      title: payment.clientName,
      detail: [payment.reference, format.dayOfMonth(payment.receivedOn)].filter(Boolean).join(sep),
      amount: format.money(payment.amountCents),
      to: paymentLink(payment.id),
    }))
  return [...clients, ...sheets, ...paid]
})

// Record payment and Prepare statement pick the client first.
const clients = useClientsQuery()
const owedBy = computed(() => new Map((aging.data.value?.clients ?? []).map((row) => [row.clientId, row.owedCents])))
const pickable = computed<PickableClient[]>(() =>
  (clients.data.value ?? []).filter((client) => client.active).map((client) => ({ id: client.id, name: client.name, ...(owedBy.value.has(client.id) ? { owedCents: owedBy.value.get(client.id) } : {}) })),
)
const picking = ref<'pay' | 'prepare'>('pay')
const picker = useTemplateRef('picker')
const preparing = usePrepareStatement()
const recording = useRecordPayment()
const paySheet = useTemplateRef('paySheet')
const session = useOfficeSessionQuery()

function startPicking(kind: 'pay' | 'prepare') {
  picking.value = kind
  preparing.clear()
  picker.value?.open()
}
async function picked(client: PickableClient) {
  if (picking.value === 'prepare') {
    if (await preparing.prepare(client.id)) picker.value?.close()
    return
  }
  picker.value?.close()
  recording.start(client.id, client.name, undefined, true)
  paySheet.value?.open('all')
}
async function savePayment(payment: Parameters<typeof recording.save>[0]) {
  if (await recording.save(payment)) paySheet.value?.close()
}

const title = computed(() => t('office.payments.title'))
const lead = computed<BarTool>(() => ({ key: 'pay', priority: 0, icon: 'cash', word: t('barWords.pay'), label: t('office.payment.record') }))
const tools = computed<BarTool[]>(() => [
  { key: 'search', priority: 1, icon: 'search', word: t('barWords.search'), label: t('office.payments.search') },
  { key: 'prepare', priority: 2, icon: 'receipt', word: t('barWords.statement'), label: t('office.statement.prepare') },
])
function pick(key: string) {
  if (key === 'pay') startPicking('pay')
  else if (key === 'prepare') startPicking('prepare')
  else findDrawer.value?.open()
}
</script>

<template>
  <OfficeLayout :title="title" toolbar :back="{ name: 'office-inbox' }">
    <template #actions>
      <BarTools :lead="lead" :tools="tools" :title="title" @use="pick" />
    </template>
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
      <PillTrack :label="title" :count="3" :at="views.indexOf(view)" :slides="slides">
        <button v-for="each in views" :key="each" type="button" :class="[pillSegment, view === each ? pillActive : pillIdle]" :aria-pressed="view === each" @click="choose(each, $event)">
          {{ viewWord[each]() }}
        </button>
      </PillTrack>
      <AsyncRegion class="mt-4" :region="region" shape="cards" @retry="retry">
        <template v-if="view === 'owed'">
          <p v-if="aging.data.value?.clients.length === 0" class="py-10 text-center text-muted">{{ t('office.payments.noneOwed') }}</p>
          <AgingRows v-else-if="aging.data.value" :report="aging.data.value" :link-of="clientLink" :chosen="chosen" />
        </template>
        <template v-else-if="view === 'statements'">
          <div v-if="statements.data.value?.length === 0" class="py-10 text-center">
            <p class="text-muted">{{ t('office.payments.noStatements') }}</p>
            <button type="button" class="pressable mt-3 min-h-11 rounded-lg px-4 font-semibold text-brand-text active:bg-tap" @click="startPicking('prepare')">{{ t('office.statement.prepare') }}</button>
          </div>
          <StatementRows v-else-if="statements.data.value" :statements="statements.data.value" :link-of="statementLink" :chosen="chosen" />
        </template>
        <template v-else>
          <div v-if="payments.data.value?.length === 0" class="py-10 text-center">
            <p class="text-muted">{{ t('office.payments.noPayments') }}</p>
            <button type="button" class="pressable mt-3 min-h-11 rounded-lg px-4 font-semibold text-brand-text active:bg-tap" @click="startPicking('pay')">{{ t('office.payment.record') }}</button>
          </div>
          <PaymentRows v-else-if="payments.data.value" :payments="payments.data.value" :link-of="paymentLink" :chosen="chosen" />
        </template>
      </AsyncRegion>
    </div>
    <PaymentsFindDrawer ref="findDrawer" v-model="words" :found="found" :searching="byReference.isFetching.value" />
    <ClientPicker
      ref="picker"
      :title="picking === 'pay' ? t('office.payment.record') : t('office.statement.prepare')"
      :clients="pickable"
      :loading="clients.isPending.value"
      :error="preparing.said.value"
      @pick="picked"
    />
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
