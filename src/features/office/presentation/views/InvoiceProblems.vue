<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { isOverdue } from '@core/invoicing'

import AppIcon from '@/shared/AppIcon.vue'
import { useOfficeOrdersQuery, usePrintProblemsQuery } from '../../data/queries'

/**
 * What is stuck on our side: invoices not issued minutes after they should be, and invoices
 * that did not print by themselves. Worked out here from what is read, so it shows even if
 * the server's clock has stopped. It goes when there is nothing stuck.
 */
const { t } = useI18n()
const orders = useOfficeOrdersQuery()
const prints = usePrintProblemsQuery()

const overdue = computed(() => (orders.data.value ?? []).filter((order) => !order.invoiced && isOverdue(order, orders.dataUpdatedAt.value)))
</script>

<template>
  <div v-if="overdue.length > 0 || (prints.data.value?.length ?? 0) > 0" class="flex items-start gap-2 bg-problem-tint px-4 py-2.5 text-sm font-semibold text-problem" role="alert">
    <AppIcon name="alert" :size="20" class="shrink-0" />
    <ul class="min-w-0">
      <li v-for="order in overdue" :key="order.reference">
        <RouterLink class="underline underline-offset-4" :to="{ name: 'office-order', params: { reference: order.reference } }">{{ t('office.problems.notIssued', { reference: order.reference }) }}</RouterLink>
      </li>
      <li v-for="problem in prints.data.value" :key="problem.number">
        <RouterLink class="underline underline-offset-4" :to="{ name: 'office-order', params: { reference: problem.reference } }">{{ t('office.problems.notPrinted', { number: problem.number }) }}</RouterLink>
      </li>
    </ul>
  </div>
</template>
