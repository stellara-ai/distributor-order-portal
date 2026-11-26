<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { Cents } from '@core/money'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { InvoiceState } from '../../model/invoice'

/**
 * The order's invoice, by its number and total: opens the PDF in the browser's own viewer, which on a
 * phone also prints and shares it. A desk has Print beside it. Number and total share a line
 * until they no longer fit on it. The total is there while the invoice is prepared, too.
 */
defineProps<{
  invoice: InvoiceState
  total: Cents
  /** The order whose invoice can be signed or marked delivered. */
  sign?: string
  /** The office's view the order was opened from: signing returns to it. */
  view?: string
}>()
const emit = defineEmits<{ print: [url: string]; retry: [] }>()

const { t } = useI18n()
const format = useFormat()
const button = 'raised pressable rounded-lg border border-key-edge bg-key px-3.5 font-normal hc:font-semibold active:bg-tap'
const line = 'flex min-h-13 min-w-0 flex-1 flex-wrap content-center items-baseline justify-between gap-x-3 px-3.5 py-1.5'
const amount = 'tabular max-w-full text-xl leading-tight font-strong text-ink [overflow-wrap:anywhere]'
</script>

<template>
  <div>
  <div class="flex min-h-13 items-center gap-2">
    <p v-if="invoice.kind === 'loading'" :class="line" class="rounded-lg border border-transparent bg-well text-muted">
      <span role="status">{{ t('office.invoice.loading') }}</span>
      <span :class="amount">{{ format.money(total) }}</span>
    </p>
    <template v-else-if="invoice.kind === 'failed'">
      <p :class="line" class="pl-0">
        <span class="text-sm font-semibold text-problem" role="alert">{{ t('office.invoice.failed') }}</span>
        <span :class="amount">{{ format.money(total) }}</span>
      </p>
      <button type="button" :class="button" class="min-h-13 shrink-0" @click="emit('retry')">{{ t('office.notice.tryAgain') }}</button>
    </template>
    <template v-else>
      <a :href="invoice.open" target="_blank" rel="noopener" :class="[button, line]">
        <span class="tabular max-w-full [overflow-wrap:anywhere]">{{ t('office.invoice.open', { number: invoice.number }) }}</span>
        <span :class="amount">{{ format.money(total) }}</span>
      </a>
      <button
        type="button"
        :class="button"
        class="flex min-h-13 shrink-0 items-center justify-center gap-1.5 self-stretch whitespace-nowrap max-desk:hidden"
        :aria-label="t('office.invoice.printNumber', { number: invoice.number })"
        @click="emit('print', invoice.url)"
      >
        <AppIcon name="printer" :size="20" />
        <span>{{ t('office.invoice.print') }}</span>
      </button>
    </template>
  </div>
    <!-- Signed here by whoever receives it, the device handed over; or only marked. -->
    <div v-if="sign" class="mt-2 grid grid-cols-2 gap-2 @max-[22rem]/app:grid-cols-1">
      <RouterLink :to="{ name: 'office-sign', params: { reference: sign }, query: view ? { view } : {} }" :class="button" class="flex min-h-13 items-center justify-center text-center">{{ t('signing.sign') }}</RouterLink>
      <RouterLink :to="{ name: 'office-deliver', params: { reference: sign }, query: view ? { view } : {} }" :class="button" class="flex min-h-13 items-center justify-center text-center">{{ t('signing.markDelivered') }}</RouterLink>
    </div>
  </div>
</template>
