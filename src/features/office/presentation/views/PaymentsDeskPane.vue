<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import { usePaymentsQuery, useStatementQuery } from '../../data/queries'
import PaymentBody from '../components/statements/PaymentBody.vue'
import StatementBody from '../components/statements/StatementBody.vue'
import ClientMoney from './ClientMoney.vue'
import ClientStatements from './ClientStatements.vue'

/**
 * Beside the Payments list on a desk (payments-spec.md, section 10), the row chosen: a client's
 * balance, aging and statements; a statement as its page shows it; a payment as its page shows it.
 * Open goes to its own page, where its tools are.
 */
const props = defineProps<{ view: 'owed' | 'statements' | 'payments'; id: string }>()
const { t } = useI18n()

const statement = useStatementQuery(computed(() => (props.view === 'statements' ? props.id : '')))
const payments = usePaymentsQuery(computed(() => (props.view === 'payments' ? { paymentId: props.id } : undefined)))
const statementRegion = useRegion(statement)
const paymentRegion = useRegion(payments)
const payment = computed(() => payments.data.value?.[0])

const open = computed<RouteLocationRaw>(() =>
  props.view === 'owed'
    ? { name: 'office-client', params: { clientId: props.id } }
    : props.view === 'statements'
      ? { name: 'office-statement', params: { statementId: props.id } }
      : { name: 'office-payment', params: { paymentId: props.id }, query: { from: 'payments' } },
)
const paymentLink = (paymentId: string) => ({ name: 'office-payment', params: { paymentId }, query: { statement: props.id } })
</script>

<template>
  <section class="min-w-0" :aria-label="t('office.payments.open')">
    <div class="mb-3 flex justify-end">
      <RouterLink :to="open" class="raised pressable inline-flex min-h-11 items-center rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap">{{ t('office.payments.open') }}</RouterLink>
    </div>
    <template v-if="view === 'owed'">
      <ClientMoney :client-id="id" />
      <ClientStatements class="mt-6" :client-id="id" />
    </template>
    <AsyncRegion v-else-if="view === 'statements'" :region="statementRegion.region.value" shape="detail" @retry="statementRegion.retry">
      <StatementBody v-if="statement.data.value" :statement="statement.data.value" :payment-link="paymentLink" />
    </AsyncRegion>
    <AsyncRegion v-else :region="paymentRegion.region.value" shape="detail" @retry="paymentRegion.retry">
      <PaymentBody v-if="payment" :payment="payment" :actions="false" />
    </AsyncRegion>
  </section>
</template>
