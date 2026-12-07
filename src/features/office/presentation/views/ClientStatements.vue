<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import { useOfficeSessionQuery, useStatementsQuery } from '../../data/queries'
import StatementRows from '../components/statements/StatementRows.vue'
import { usePrepareStatement } from './usePrepareStatement'

/**
 * A client's statements on its page (payments-spec.md, section 7), drafts first, and Prepare
 * statement, as of today, for whoever keeps payments. Each opens its own page, and back comes here.
 */
const props = defineProps<{ clientId: string }>()
const { t } = useI18n()
const session = useOfficeSessionQuery()
const found = useStatementsQuery(computed(() => ({ clientId: props.clientId })))
const { region, retry } = useRegion(found)
const preparing = usePrepareStatement()
const mayPrepare = computed(() => session.data.value?.permissions.includes('payments.manage') ?? false)
const linkOf = (statementId: string) => ({ name: 'office-statement', params: { statementId }, query: { client: props.clientId } })
</script>

<template>
  <h2 class="quiet-label mt-6 mb-2">{{ t('office.clientMoney.statements') }}</h2>
  <AsyncRegion :region="region" shape="cards" @retry="retry">
    <p v-if="found.data.value?.length === 0" class="text-muted">{{ t('office.clientMoney.noStatements') }}</p>
    <StatementRows v-else-if="found.data.value" :statements="found.data.value" :link-of="linkOf" one-client />
  </AsyncRegion>
  <AsyncButton
    v-if="mayPrepare"
    class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap disabled:opacity-60"
    :busy="preparing.busy.value"
    :label="t('office.statement.prepare')"
    :busy-label="t('office.statement.preparing')"
    @click="preparing.prepare(clientId)"
  >
    <AppIcon name="receipt" :size="20" />{{ t('office.statement.prepare') }}
  </AsyncButton>
  <p v-if="preparing.said.value" class="mt-2 text-sm font-semibold text-problem" role="alert">{{ preparing.said.value }}</p>
</template>
