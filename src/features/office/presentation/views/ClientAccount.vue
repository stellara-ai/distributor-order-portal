<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import FoldPanel from '@/shared/FoldPanel.vue'
import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'
import { useRegion } from '@/shared/region'
import { useClientBalanceQuery, useOwedInvoicesQuery, usePaymentsQuery, useStatementsQuery } from '../../data/queries'
import ClientBalanceCard from '../components/clients/ClientBalanceCard.vue'
import { useTermsWord } from '../components/settings/termsWord'
import PaymentRows from '../components/statements/PaymentRows.vue'
import StatementRows from '../components/statements/StatementRows.vue'
import ClientBillingSetup from './ClientBillingSetup.vue'

/**
 * One client's money in Payments (owner, 2026-12-07): what it owes first (each location folding open
 * to its invoices still owed), then its statements and payments, one or the other (in the address),
 * then its billing setup in one line that folds open to change it. Recording a payment and preparing
 * a statement are the screen's tools, in its bar.
 */
const props = defineProps<{ clientId: string }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const termsWord = useTermsWord()

const id = computed(() => props.clientId)
const balance = useClientBalanceQuery(id)
const { region, retry } = useRegion(balance)

/** The location folded open; its invoices are read the first time one opens. */
const openPlace = ref<string>()
const placeOpened = ref(false)
const owed = useOwedInvoicesQuery(computed(() => (placeOpened.value ? props.clientId : undefined)))
function togglePlace(locationId: string) {
  placeOpened.value = true
  openPlace.value = openPlace.value === locationId ? undefined : locationId
}

type History = 'statements' | 'payments'
const histories: History[] = ['statements', 'payments']
const history = computed<History>(() => (route.query.history === 'payments' ? 'payments' : 'statements'))
const slides = ref(false)
function choose(next: History, event: MouseEvent) {
  slides.value = event.detail > 0
  void router.replace({ query: { ...route.query, history: next } })
}
const historyWord: Record<History, () => string> = {
  statements: () => t('office.clientMoney.statements'),
  payments: () => t('office.payments.payments'),
}
const statements = useStatementsQuery(computed(() => ({ clientId: props.clientId })))
const payments = usePaymentsQuery(computed(() => (history.value === 'payments' ? { clientId: props.clientId } : undefined)))
const histRegions = { statements: useRegion(statements), payments: useRegion(payments) }
const histRegion = computed(() => histRegions[history.value].region.value)
const statementLink = (statementId: string) => ({ name: 'office-statement', params: { statementId }, query: { client: props.clientId } })
const paymentLink = (paymentId: string) => ({ name: 'office-payment', params: { paymentId }, query: { from: 'payments' } })

const setupOpen = ref(false)
const setupLine = computed(() => {
  const found = balance.data.value
  if (!found) return ''
  const contacts = found.billingContacts.length
  return [termsWord(found.terms.days), contacts === 0 ? t('office.clientMoney.noContactsShort') : t('office.clientMoney.contactCount', contacts)].join(t('order.summary.separator'))
})
</script>

<template>
  <div class="min-w-0">
    <section class="ui-card @container/money rounded-lg px-4 py-1">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <ClientBalanceCard v-if="balance.data.value" :balance="balance.data.value" :open-place="openPlace" :invoices="owed.data.value?.invoices" @place="togglePlace" />
      </AsyncRegion>
    </section>

    <PillTrack class="mt-6" :label="t('office.clientMoney.history')" :at="histories.indexOf(history)" :slides="slides">
      <button v-for="each in histories" :key="each" type="button" :class="[pillSegment, history === each ? pillActive : pillIdle]" :aria-pressed="history === each" @click="choose(each, $event)">
        {{ historyWord[each]() }}
      </button>
    </PillTrack>
    <AsyncRegion class="mt-3" :region="histRegion" shape="cards" @retry="histRegions[history].retry">
      <template v-if="history === 'statements'">
        <p v-if="statements.data.value?.length === 0" class="py-6 text-center text-muted">{{ t('office.clientMoney.noStatements') }}</p>
        <StatementRows v-else-if="statements.data.value" :statements="statements.data.value" :link-of="statementLink" one-client />
      </template>
      <template v-else>
        <p v-if="payments.data.value?.length === 0" class="py-6 text-center text-muted">{{ t('office.clientMoney.noPayments') }}</p>
        <PaymentRows v-else-if="payments.data.value" :payments="payments.data.value" :link-of="paymentLink" one-client />
      </template>
    </AsyncRegion>

    <section v-if="balance.data.value" class="mt-6">
      <button type="button" class="ui-card pressable flex min-h-14 w-full items-center gap-3 rounded-lg px-4 py-2 text-left active:bg-tap" :aria-expanded="setupOpen" @click="setupOpen = !setupOpen">
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">{{ t('office.clientMoney.setup') }}</span>
          <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ setupLine }}</span>
        </span>
        <span class="shrink-0 font-semibold text-brand-text">{{ t('office.clientMoney.change') }}</span>
        <AppIcon name="chevron-down" :size="18" class="shrink-0 text-muted transition-transform duration-(--motion-fold) ease-(--ease-out-premium) motion-reduce:transition-none" :class="setupOpen ? 'rotate-180' : ''" />
      </button>
      <FoldPanel :open="setupOpen">
        <div class="pt-3">
          <ClientBillingSetup :client-id="clientId" />
        </div>
      </FoldPanel>
    </section>
  </div>
</template>
