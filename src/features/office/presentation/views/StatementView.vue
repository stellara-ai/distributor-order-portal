<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import { type StatementCopies, usualStatementCopies } from '@core/payments'
import { resolve } from '@core/settings'
import { statementNumber } from '@core/statements'

import AsyncRegion from '@/shared/AsyncRegion.vue'
import BarTools, { type BarTool } from '@/shared/BarTools.vue'
import { useFormat } from '@/shared/format'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { useCancelStatement, useClientBalanceQuery, useOfficeSessionQuery, useOpeningBalanceQuery, useSendStatement, useSettingsQuery, useStatementQuery } from '../../data/queries'
import RecordPaymentSheet from '../components/RecordPaymentSheet.vue'
import CancelStatementSheet from '../components/statements/CancelStatementSheet.vue'
import SendStatementSheet from '../components/statements/SendStatementSheet.vue'
import StatementBody from '../components/statements/StatementBody.vue'
import { stageOf } from '../components/statements/statementWords'
import OfficeLayout from './OfficeLayout.vue'
import { usePrepareStatement } from './usePrepareStatement'
import { useRecordPayment } from './useRecordPayment'
import ActionFind from './ActionFind.vue'
import ActionSearch from './ActionSearch.vue'

/**
 * One statement on a page of its own (payments-spec.md, sections 8 and 10). Send leads, in its place:
 * the first send to the client's billing contacts who receive statements, Try again after a failure,
 * Send again once sent. Under Actions: Record payment (its invoices still owed ticked), its PDF and
 * spreadsheet, Prepare again over a draft, and, last and apart, Cancel statement. Every change goes
 * through the statement use cases an agent calls too; the page follows the worker while it builds
 * and sends.
 */
const props = defineProps<{ statementId: string }>()
const { t } = useI18n()
const route = useRoute()
const format = useFormat()

const found = useStatementQuery(computed(() => props.statementId))
const { region, retry } = useRegion(found)
const statement = computed(() => found.data.value)
const stage = computed(() => (statement.value ? stageOf(statement.value) : undefined))
const sending = computed(() => statement.value?.sends.some((send) => send.status === 'waiting' || send.status === 'sending') ?? false)
const title = computed(() => (statement.value ? statementNumber(statement.value.number) : t('office.statement.title')))
const about = computed(() => (statement.value ? `${statementNumber(statement.value.number)}${t('order.summary.separator')}${statement.value.clientName}${t('order.summary.separator')}${format.money(statement.value.totals.dueCents)}` : ''))

/** Back to the client's page it was opened from, else to the Payments screen's statements, this one chosen. */
const fromClient = computed(() => (typeof route.query.client === 'string' ? route.query.client : undefined))
const back = computed(() =>
  fromClient.value
    ? { name: 'office-client', params: { clientId: fromClient.value } }
    : { name: 'office-payments', query: { view: 'statements', open: props.statementId } },
)
const paymentLink = (paymentId: string) => ({ name: 'office-payment', params: { paymentId }, query: { statement: props.statementId } })

const balance = useClientBalanceQuery(computed(() => statement.value?.clientId ?? ''))
const contacts = computed(() => (balance.data.value?.billingContacts ?? []).filter((contact) => contact.receivesStatements).map((contact) => contact.email))
const everyone = computed(() => (balance.data.value?.billingContacts ?? []).map((contact) => contact.email))
/** Whether the business keeps copies of the statements it sends, so the first send says so only then. */
const settings = useSettingsQuery()
const withCopies = computed(() => {
  const copies = (resolve({ business: settings.data.value?.values ?? {} }, 'statements.copyTo') as StatementCopies | undefined) ?? usualStatementCopies
  return copies.business || copies.accountant || copies.people.length > 0
})

/** Statements are sent only once the opening balance is set. */
const opening = useOpeningBalanceQuery()
const sendSheet = useTemplateRef('sendSheet')
const send = useSendStatement()
const sendFailed = ref<string>()
let sendRequest = crypto.randomUUID()
function openSend() {
  sendFailed.value = undefined
  sendRequest = crypto.randomUUID()
  sendSheet.value?.open()
}
async function sendIt(to?: string[]) {
  sendFailed.value = undefined
  try {
    await send.mutateAsync({ statementId: props.statementId, requestId: sendRequest, ...(to ? { to } : {}) })
    sendSheet.value?.close()
  } catch (error) {
    sendFailed.value = problemOf(error, t('office.statement.notSent'))
  }
}

const cancelSheet = useTemplateRef('cancelSheet')
const canceling = useCancelStatement()
const cancelFailed = ref<string>()
async function cancelIt(reason: string) {
  cancelFailed.value = undefined
  try {
    await canceling.mutateAsync({ statementId: props.statementId, reason })
    cancelSheet.value?.close()
  } catch (error) {
    cancelFailed.value = problemOf(error, t('office.payment.failed'))
  }
}

const preparing = usePrepareStatement()
const paySheet = useTemplateRef('paySheet')
const recording = useRecordPayment()
const session = useOfficeSessionQuery()
/** Record payment: the client's owed invoices, this statement's still owed ticked. */
function recordPayment() {
  const shown = statement.value
  if (!shown) return
  recording.start(shown.clientId, shown.clientName, shown.id)
  paySheet.value?.open(shown.sections.flatMap((section) => section.lines.map((line) => line.invoiceId)))
}
async function savePayment(payment: Parameters<typeof recording.save>[0]) {
  if (await recording.save(payment)) paySheet.value?.close()
}
/** Ticked only where the client still owes it now. */
const owedNow = computed(() => recording.owed.value)

function problemOf(error: unknown, otherwise: string): string {
  if (isNotAllowed(error)) return t('common.notAllowed')
  if (error instanceof RefusedError && error.refusal === 'stale') return t('office.statement.stale')
  if (error instanceof RefusedError && error.refusal === 'invalid') return t('office.statement.noOneToSend')
  return otherwise
}

const lead = computed<BarTool>(() => {
  const now = stage.value
  const label = now === 'sent' ? t('office.statement.sendAgain') : now === 'failed' ? t('office.statement.tryAgain') : t('office.statement.send')
  const why =
    now === 'canceled'
      ? t('office.statement.stage.canceled')
      : now === 'building'
        ? t('office.statement.stage.building')
        : statement.value && !statement.value.ready
          ? t('office.statement.prepareFirst')
          : now === 'draft' && contacts.value.length === 0
            ? t('office.statement.noContacts')
            : opening.data.value === null
              ? t('office.statement.openingFirst')
              : undefined
  return {
    key: 'send',
    priority: 0,
    icon: 'send',
    word: t('barWords.send'),
    label,
    ...(sending.value || send.isPending.value ? { state: 'busy' as const } : why || !statement.value ? { state: 'off' as const, ...(why ? { why } : {}) } : {}),
  }
})
const tools = computed<BarTool[]>(() => {
  const shown = statement.value
  const draft = stage.value === 'draft' || stage.value === 'failed'
  const off = (why: string) => ({ state: 'off' as const, why })
  return [
    { key: 'pay', priority: 1, icon: 'cash', word: t('barWords.pay'), label: t('office.payment.record'), ...(stage.value === 'canceled' ? off(t('office.statement.stage.canceled')) : {}) },
    { key: 'pdf', priority: 2, icon: 'receipt', word: t('barWords.pdf'), label: t('office.statement.pdf'), ...(shown?.files ? { href: shown.files.pdf } : off(t('office.statement.stage.building'))) },
    { key: 'sheet', priority: 3, icon: 'download', word: t('barWords.sheet'), label: t('office.statement.sheet'), ...(shown?.files?.sheet ? { href: shown.files.sheet } : off(t('office.statement.noSheet'))) },
    { key: 'again', priority: 4, icon: 'repeat', word: t('barWords.prepareAgain'), label: t('office.statement.prepareAgain'), ...(draft && !sending.value ? {} : off(t('office.statement.onlyDrafts'))) },
    { key: 'cancel', priority: 5, final: true, icon: 'circle-x', word: t('barWords.cancel'), label: t('office.statement.cancel'), ...(draft && !sending.value ? {} : off(t('office.statement.onlyDrafts'))) },
  ]
})
function pick(key: string) {
  if (key === 'send') openSend()
  else if (key === 'pay') recordPayment()
  else if (key === 'again' && statement.value) void preparing.prepare(statement.value.clientId, { replaces: statement.value.id, ...(statement.value.locationId ? { locationId: statement.value.locationId } : {}) })
  else if (key === 'cancel') {
    cancelFailed.value = undefined
    cancelSheet.value?.open()
  }
}
</script>

<template>
  <OfficeLayout :title="title" toolbar :back="back">
    <template #actions>
      <BarTools :lead="lead" :tools="tools" :title="title" :detail="statement?.clientName" @use="pick">
        <template #search="{ close }"><ActionSearch @done="close" /></template>
        <template #beside><ActionFind /></template>
      </BarTools>
    </template>
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
      <p v-if="preparing.said.value" class="mb-3 rounded-lg bg-problem-tint px-3 py-2 font-semibold text-problem" role="alert">{{ preparing.said.value }}</p>
      <AsyncRegion :region="region" shape="detail" @retry="retry">
        <p v-if="!statement" class="py-10 text-center text-muted">{{ t('office.statement.notFound') }}</p>
        <StatementBody v-else :statement="statement" :payment-link="paymentLink" />
      </AsyncRegion>
    </div>
    <SendStatementSheet ref="sendSheet" :about="about" :again="stage === 'sent'" :contacts="contacts" :with-copies="withCopies" :everyone="everyone" :busy="send.isPending.value" :error="sendFailed" @send="sendIt" />
    <CancelStatementSheet ref="cancelSheet" :about="about" :busy="canceling.isPending.value" :error="cancelFailed" @cancel="cancelIt" />
    <RecordPaymentSheet
      v-if="session.data.value"
      ref="paySheet"
      :client-name="statement?.clientName ?? ''"
      :owed="owedNow"
      :loading="recording.loading.value"
      :today="session.data.value.today"
      :busy="recording.busy.value"
      :error="recording.failed.value"
      @save="savePayment"
    />
  </OfficeLayout>
</template>
