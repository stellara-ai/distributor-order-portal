<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { InvoiceState } from '../../model/invoice'

/**
 * The order's invoice, by its number: opens the PDF in the browser's own viewer, which on a
 * phone also prints and shares it. A desk has Print beside it.
 */
defineProps<{ invoice: InvoiceState }>()
const emit = defineEmits<{ print: [url: string]; retry: [] }>()

const { t } = useI18n()
const button = 'pressable flex min-h-13 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-key-edge bg-key px-3.5 font-normal hc:font-semibold active:bg-tap'
</script>

<template>
  <div class="flex min-h-13 items-center gap-2">
    <p v-if="invoice.kind === 'loading'" class="flex-1 text-center text-muted" role="status">{{ t('office.invoice.loading') }}</p>
    <template v-else-if="invoice.kind === 'failed'">
      <p class="flex-1 text-sm font-semibold text-problem" role="alert">{{ t('office.invoice.failed') }}</p>
      <button type="button" :class="button" @click="emit('retry')">{{ t('office.notice.tryAgain') }}</button>
    </template>
    <template v-else>
      <a :href="invoice.url" target="_blank" rel="noopener" :class="button" class="tabular flex-1 text-center [overflow-wrap:anywhere]">
        {{ t('office.invoice.open', { number: invoice.number }) }}
      </a>
      <button
        type="button"
        :class="button"
        class="whitespace-nowrap max-desk:hidden"
        :aria-label="t('office.invoice.printNumber', { number: invoice.number })"
        @click="emit('print', invoice.url)"
      >
        <AppIcon name="printer" :size="20" />
        <span>{{ t('office.invoice.print') }}</span>
      </button>
    </template>
  </div>
</template>
