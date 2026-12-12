<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { InvoiceState } from '../../model/invoice'

/**
 * The order's invoice, by its number: opens the PDF in the browser's own viewer, which on a phone
 * also prints and shares it. A desk has Print beside it. The total sits above it, as on every
 * order, so the bar keeps one layout from one order to the next.
 */
defineProps<{
  invoice: InvoiceState
  /** The order whose invoice can be signed or marked delivered. */
  sign?: string
  /** Its invoice is signed already: it is only marked delivered, under that signature. */
  signed?: boolean
  /** The office's view the order was opened from: signing returns to it. */
  view?: string
  /**
   * On a phone the invoice, Sign and the rest are in the bottom toolbar: here only while the invoice
   * is being made, or failed. One made already that is only being read shows nothing here; the
   * toolbar holds its tools' places (owner, 2026-12-04).
   */
  toolsInBar?: boolean
}>()
const emit = defineEmits<{ print: [url: string]; retry: [] }>()

const { t } = useI18n()
const button = 'raised pressable rounded-lg border border-key-edge bg-key px-3.5 font-normal hc:font-semibold active:bg-tap'
const line = 'flex min-h-13 min-w-0 flex-1 items-center justify-center px-3.5 py-1.5 text-center'
// A desk reads the invoice and prints it from words in the business's color, no edge (owner, 2026-12-12).
const words = 'desk:min-h-10 desk:flex-none desk:gap-2 desk:self-auto desk:rounded-md desk:border-transparent desk:bg-transparent desk:px-2 desk:py-0 desk:text-sm desk:font-medium desk:text-brand-text desk:shadow-none desk:transition-colors desk:duration-150 desk:ease-out desk:hover:bg-brand-tint desk:active:bg-brand-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-text'
</script>

<template>
  <div v-if="!toolsInBar || invoice.kind === 'making' || invoice.kind === 'failed'">
  <div class="flex min-h-13 items-center gap-2 desk:min-h-10 desk:justify-between">
    <p v-if="invoice.kind === 'making' || invoice.kind === 'loading'" :class="line" class="rounded-lg border border-transparent bg-well text-muted">
      <span role="status">{{ invoice.kind === 'making' ? t('office.invoice.making') : t('office.invoice.loading') }}</span>
    </p>
    <template v-else-if="invoice.kind === 'failed'">
      <p :class="line" class="justify-start pl-0 text-left">
        <span class="text-sm font-semibold text-problem" role="alert">{{ t('office.invoice.failed') }}</span>
      </p>
      <button type="button" :class="button" class="min-h-13 shrink-0" @click="emit('retry')">{{ t('office.notice.tryAgain') }}</button>
    </template>
    <template v-else>
      <a :href="invoice.open" target="_blank" rel="noopener" :class="[button, line, words]" class="desk:-ml-2">
        <AppIcon name="file-text" :size="17" class="hidden desk:block" />
        <span class="tabular max-w-full [overflow-wrap:anywhere]">{{ t('office.invoice.open', { number: invoice.number }) }}</span>
      </a>
      <button
        type="button"
        :class="[button, words]"
        class="flex min-h-13 shrink-0 items-center justify-center gap-1.5 self-stretch whitespace-nowrap max-desk:hidden desk:-mr-2"
        :aria-label="t('office.invoice.printNumber', { number: invoice.number })"
        @click="emit('print', invoice.url)"
      >
        <AppIcon name="printer" :size="17" />
        <span>{{ t('office.invoice.print') }}</span>
      </button>
    </template>
  </div>
    <!--
      The next step leads, in the business's color, as Confirm does on a new order: signing it here,
      the device handed over. Marking it delivered without a signature is the exception, so it is
      quieter, under it. Once signed, marking it delivered is the next step. On a desk the two share a
      row, Mark delivered outlined on the left and Sign on the right (owner, 2026-12-12).
    -->
    <div v-if="sign && !toolsInBar" class="mt-2 flex flex-col gap-1 desk:grid desk:gap-2.5" :class="signed ? 'desk:grid-cols-1' : 'desk:grid-cols-[1.4fr_1fr]'">
      <RouterLink
        :to="{ name: signed ? 'office-deliver' : 'office-sign', params: { reference: sign }, query: view ? { view } : {} }"
        class="raised pressable flex min-h-13 items-center justify-center rounded-lg bg-brand px-3.5 text-center font-normal text-on-brand hc:font-semibold active:bg-brand-press desk:min-h-11 desk:gap-2 desk:text-sm desk:font-medium desk:shadow-none desk:transition-colors desk:duration-150 desk:ease-out desk:hover:bg-brand-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-text"
      >
        <AppIcon :name="signed ? 'truck' : 'pen-line'" :size="17" class="hidden desk:block" />
        {{ signed ? t('signing.markDelivered') : t('signing.sign') }}
      </RouterLink>
      <RouterLink v-if="!signed" :to="{ name: 'office-deliver', params: { reference: sign }, query: view ? { view } : {} }" class="pressable flex min-h-11 items-center justify-center rounded-lg font-semibold text-brand-text active:bg-tap desk:order-first desk:gap-2 desk:border desk:border-line-strong desk:bg-ground desk:px-3.5 desk:text-sm desk:font-medium desk:text-ink desk:transition-colors desk:duration-150 desk:ease-out desk:hover:bg-well focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-text">
        <AppIcon name="truck" :size="17" class="hidden desk:block" />
        {{ t('signing.markDelivered') }}
      </RouterLink>
    </div>
  </div>
</template>
