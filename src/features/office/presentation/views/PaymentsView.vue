<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'


import AsyncRegion from '@/shared/AsyncRegion.vue'
import BarTools, { type BarTool } from '@/shared/BarTools.vue'
import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'
import { useRegion } from '@/shared/region'
import { useDesk } from '@/shared/useDesk'
import { useAgingQuery, useClientsQuery, useOfficeSessionQuery, useOpeningBalanceQuery, usePaymentsQuery, useStatementsQuery } from '../../data/queries'
import ClientPicker, { type PickableClient } from '../components/ClientPicker.vue'
import RecordPaymentSheet from '../components/RecordPaymentSheet.vue'
import AgingRows from '../components/statements/AgingRows.vue'
import PaymentRows from '../components/statements/PaymentRows.vue'
import PaymentsFindDrawer from '../components/statements/PaymentsFindDrawer.vue'
import StatementForSheet from '../components/statements/StatementForSheet.vue'
import StatementRows from '../components/statements/StatementRows.vue'
import OfficeLayout from './OfficeLayout.vue'
import PaymentsDeskPane from './PaymentsDeskPane.vue'
import { usePrepareFor } from './usePrepareFor'
import { usePaymentsFind } from './usePaymentsFind'
import { useRecordPayment } from './useRecordPayment'
import ActionFind from './ActionFind.vue'
import ActionSearch from './ActionSearch.vue'

/**
 * Office → Payments (payments-spec.md, section 10): Owed (every client owing, overdue first),
 * Statements (drafts first, then the newest) and Payments (newest first), the view in the address.
 * Record payment leads, in its place; under Actions, Search (client, statement, invoice or check
 * number, amount) and Prepare statement. Both pick the client first. On a desk, the row chosen opens
 * beside the list (the first, until one is), as Orders does; Open goes to its page.
 */
type View = 'owed' | 'statements' | 'payments'
const views: View[] = ['owed', 'statements', 'payments']
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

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

const clientLink = (clientId: string) => ({ name: 'office-payments-client', params: { clientId } })
const statementLink = (statementId: string) => ({ name: 'office-statement', params: { statementId } })
const paymentLink = (paymentId: string) => ({ name: 'office-payment', params: { paymentId }, query: { from: 'payments' } })

const desk = useDesk()
/** A row's link: its page on a phone; on a desk, the same screen with it open beside the list. */
const rowLink = (page: (id: string) => object) => (id: string) => (desk.value ? { name: 'office-payments', query: { view: view.value, open: id }, replace: true } : page(id))
const firstRow = computed(() =>
  view.value === 'owed' ? aging.data.value?.clients[0]?.clientId : view.value === 'statements' ? statements.data.value?.[0]?.id : payments.data.value?.[0]?.id,
)
/** On a desk, what shows beside the list: the row chosen, else the first. */
const shown = computed(() => (desk.value ? (chosen.value ?? firstRow.value) : undefined))

// Search: what the screen has read, and older payments by their exact check number.
const findDrawer = useTemplateRef('findDrawer')
const words = ref('')
const { found, byReference } = usePaymentsFind(words, { aging, statements, payments }, { clientLink, statementLink, paymentLink })

// Record payment and Prepare statement pick the client first.
const clients = useClientsQuery()
const owedBy = computed(() => new Map((aging.data.value?.clients ?? []).map((row) => [row.clientId, row.owedCents])))
const pickable = computed<PickableClient[]>(() =>
  (clients.data.value ?? []).filter((client) => client.active).map((client) => ({ id: client.id, name: client.name, ...(owedBy.value.has(client.id) ? { owedCents: owedBy.value.get(client.id) } : {}) })),
)
const picking = ref<'pay' | 'prepare'>('pay')
const picker = useTemplateRef('picker')
const forSheet = useTemplateRef('forSheet')
const preparing = usePrepareFor(() => forSheet.value)
const recording = useRecordPayment()
const paySheet = useTemplateRef('paySheet')
const session = useOfficeSessionQuery()
/** Until it is set, statements are not sent: the screen says so first. */
const opening = useOpeningBalanceQuery()

function startPicking(kind: 'pay' | 'prepare') {
  picking.value = kind
  preparing.clear()
  picker.value?.open()
}
async function picked(client: PickableClient) {
  if (picking.value === 'prepare') {
    const went = await preparing.start(client.id, client.name)
    if (went !== false) picker.value?.close()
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
/** On a desk, the client open beside Owed is the one Record payment and Prepare statement act on; otherwise they pick one first. */
const shownClient = computed(() => (view.value === 'owed' && shown.value ? aging.data.value?.clients.find((row) => row.clientId === shown.value) : undefined))
const barTitle = computed(() => shownClient.value?.clientName ?? title.value)
function pick(key: string) {
  const client = shownClient.value
  if (key === 'search') findDrawer.value?.open()
  else if (!client) startPicking(key === 'prepare' ? 'prepare' : 'pay')
  else if (key === 'prepare') void preparing.start(client.clientId, client.clientName)
  else {
    recording.start(client.clientId, client.clientName, undefined, true)
    paySheet.value?.open('all')
  }
}
</script>

<template>
  <OfficeLayout :title="title" toolbar :back="{ name: 'office-inbox' }">
    <template #actions>
      <BarTools :lead="lead" :tools="tools" :title="barTitle" @use="pick">
        <template #search="{ close }"><ActionSearch @done="close" /></template>
        <template #beside><ActionFind /></template>
      </BarTools>
    </template>
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:grid desk:max-w-6xl desk:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] desk:items-start desk:gap-6 desk:px-6 desk:pt-6">
      <div class="min-w-0">
      <p v-if="opening.data.value === null" class="ui-card mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg py-2 pr-2 pl-4" role="status">
        <span class="min-w-0 flex-1 font-semibold">{{ t('office.opening.notice') }}</span>
        <RouterLink :to="{ name: 'office-opening-balance' }" class="pressable flex min-h-11 items-center rounded-lg px-3 font-semibold text-brand-text active:bg-tap">{{ t('office.opening.go') }}</RouterLink>
      </p>
      <p v-if="shownClient && !preparing.target.value && preparing.said.value" class="mb-3 text-sm font-semibold text-problem" role="alert">{{ preparing.said.value }}</p>
      <PillTrack :label="title" :count="3" :at="views.indexOf(view)" :slides="slides">
        <button v-for="each in views" :key="each" type="button" :class="[pillSegment, view === each ? pillActive : pillIdle]" :aria-pressed="view === each" @click="choose(each, $event)">
          {{ viewWord[each]() }}
        </button>
      </PillTrack>
      <AsyncRegion class="mt-4" :region="region" shape="cards" @retry="retry">
        <template v-if="view === 'owed'">
          <p v-if="aging.data.value?.clients.length === 0" class="py-10 text-center text-muted">{{ t('office.payments.noneOwed') }}</p>
          <AgingRows v-else-if="aging.data.value" :report="aging.data.value" :link-of="rowLink(clientLink)" :chosen="shown ?? chosen" :follow="desk" />
        </template>
        <template v-else-if="view === 'statements'">
          <div v-if="statements.data.value?.length === 0" class="py-10 text-center">
            <p class="text-muted">{{ t('office.payments.noStatements') }}</p>
            <button type="button" class="pressable mt-3 min-h-11 rounded-lg px-4 font-semibold text-brand-text active:bg-tap" @click="startPicking('prepare')">{{ t('office.statement.prepare') }}</button>
          </div>
          <StatementRows v-else-if="statements.data.value" :statements="statements.data.value" :link-of="rowLink(statementLink)" :chosen="shown ?? chosen" :follow="desk" />
        </template>
        <template v-else>
          <div v-if="payments.data.value?.length === 0" class="py-10 text-center">
            <p class="text-muted">{{ t('office.payments.noPayments') }}</p>
            <button type="button" class="pressable mt-3 min-h-11 rounded-lg px-4 font-semibold text-brand-text active:bg-tap" @click="startPicking('pay')">{{ t('office.payment.record') }}</button>
          </div>
          <PaymentRows v-else-if="payments.data.value" :payments="payments.data.value" :link-of="rowLink(paymentLink)" :chosen="shown ?? chosen" :follow="desk" />
        </template>
      </AsyncRegion>
      </div>
      <PaymentsDeskPane v-if="shown" :key="`${view}-${shown}`" :view="view" :id="shown" />
    </div>
    <PaymentsFindDrawer ref="findDrawer" v-model="words" :found="found" :searching="byReference.isFetching.value" />
    <ClientPicker
      ref="picker"
      :title="picking === 'pay' ? t('office.payment.record') : t('office.statement.prepare')"
      :clients="pickable"
      :loading="clients.isPending.value"
      :error="preparing.target.value ? undefined : preparing.said.value"
      @pick="picked"
    />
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
