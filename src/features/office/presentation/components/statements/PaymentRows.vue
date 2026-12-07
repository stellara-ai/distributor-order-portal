<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { useFormat } from '@/shared/format'
import { vListKeys } from '@/shared/listKeys'
import type { PaymentRecord } from '../../../model/payments'
import { useMethodWords } from '../methodWords'

/** Payments as rows, newest first: what came, from whom, how and when; one reversed is struck through. */
defineProps<{ payments: PaymentRecord[]; linkOf: (paymentId: string) => RouteLocationRaw; chosen?: string; /** On a desk, a row moved to by the keys opens beside the list. */ follow?: boolean; /** On a client's money the client goes without saying: how it came leads. */ oneClient?: boolean }>()
const emit = defineEmits<{ open: [paymentId: string] }>()
const { t } = useI18n()
const format = useFormat()
const methodWord = useMethodWords()
const how = (payment: PaymentRecord) => [methodWord(payment.method), payment.reference].filter(Boolean).join(' ')
</script>

<template>
  <ul v-list-keys="{ follow }" class="ui-card divide-y divide-line overflow-hidden rounded-lg">
    <li v-for="payment in payments" :key="payment.id" :class="payment.id === chosen ? 'ui-chosen' : ''">
      <RouterLink :to="linkOf(payment.id)" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap" @click="emit('open', payment.id)">
        <span class="min-w-0 flex-1">
          <template v-if="oneClient">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ how(payment) }}</span>
            <span class="block text-sm text-muted">{{ format.dayOfMonth(payment.receivedOn) }}</span>
          </template>
          <template v-else>
            <span class="block font-semibold break-words">{{ payment.clientName }}</span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ how(payment) }}{{ t('order.summary.separator') }}{{ format.dayOfMonth(payment.receivedOn) }}</span>
          </template>
        </span>
        <span class="flex shrink-0 flex-col items-end">
          <span class="tabular font-semibold" :class="payment.reversed ? 'text-muted line-through' : ''">{{ format.money(payment.amountCents) }}</span>
          <span v-if="payment.reversed" class="text-sm font-semibold text-problem">{{ t('office.payment.reversedShort') }}</span>
        </span>
      </RouterLink>
    </li>
  </ul>
</template>
