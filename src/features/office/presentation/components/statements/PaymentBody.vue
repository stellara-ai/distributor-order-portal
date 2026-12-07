<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import type { PaymentRecord } from '../../../model/payments'
import { useMethodWords } from '../methodWords'

/**
 * One payment: its amount, client, method, reference and day, who recorded it, each invoice it paid
 * (with Move), the credit left, and Reverse at the foot. On its own page and beside the Payments list
 * on a desk, where the page's tools are one tap away instead.
 */
const props = defineProps<{ payment: PaymentRecord; /** Move and Reverse, while it stands. */ actions: boolean }>()
const emit = defineEmits<{ move: [application: PaymentRecord['applications'][number]]; reverse: [] }>()
const { t } = useI18n()
const format = useFormat()
const methodWord = useMethodWords()
const how = computed(() => [methodWord(props.payment.method), props.payment.reference].filter(Boolean).join(' '))
</script>

<template>
  <article class="ui-card rounded-lg p-4 desk:p-5">
    <p class="tabular text-3xl font-strong" :class="payment.reversed ? 'text-muted line-through' : ''">{{ format.money(payment.amountCents) }}</p>
    <p class="mt-1 [overflow-wrap:anywhere]">{{ payment.clientName }}</p>
    <p class="text-muted">{{ how }}{{ t('order.summary.separator') }}{{ format.dayOfMonth(payment.receivedOn) }}</p>
    <p class="mt-1 text-sm text-muted">{{ t('office.payment.recordedBy', { name: payment.recordedBy ?? t('office.payment.someone'), at: format.dateTime(payment.recordedAt) }) }}</p>
    <p v-if="payment.reversed" class="mt-3 rounded-lg bg-problem-tint px-3 py-2 font-semibold text-problem">
      {{ t('office.payment.reversedOn', { at: format.dateTime(payment.reversed.at), reason: payment.reversed.reason }) }}
    </p>

    <p class="quiet-label mt-4">{{ t('office.payment.applied') }}</p>
    <p v-if="payment.applications.length === 0" class="py-2 text-muted">{{ t('office.payment.noneApplied') }}</p>
    <ul v-else class="mt-1">
      <li v-for="application in payment.applications" :key="application.id" class="flex min-h-12 items-center gap-3 border-b border-line py-1 last:border-b-0">
        <span class="min-w-0 flex-1 font-semibold">{{ t('office.invoiceShort', { number: application.invoiceNumber }) }}</span>
        <span class="tabular" :class="application.appliedCents === 0 ? 'text-muted line-through' : ''">{{ format.money(application.amountCents) }}</span>
        <button v-if="actions && application.appliedCents > 0" type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-brand-text active:bg-tap" @click="emit('move', application)">
          {{ t('office.payment.move') }}
        </button>
      </li>
    </ul>
    <p v-if="payment.reversed === undefined && payment.creditCents > 0" class="mt-3 font-semibold">{{ t('office.payment.creditLeft', { amount: format.money(payment.creditCents) }) }}</p>
    <button v-if="actions" type="button" class="pressable mt-4 min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint" @click="emit('reverse')">
      {{ t('office.payment.reverse') }}
    </button>
  </article>
</template>
