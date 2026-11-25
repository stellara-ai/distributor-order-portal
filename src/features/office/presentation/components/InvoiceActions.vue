<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { InvoiceState } from '../../model/invoice'

/**
 * View and Print for the order's invoice. View opens the PDF in the browser's own viewer,
 * which on a phone also prints and shares it; Print is for a desk.
 */
defineProps<{ invoice: InvoiceState }>()
const emit = defineEmits<{ print: [url: string]; retry: [] }>()

const { t } = useI18n()
const secondary = 'pressable flex min-h-13 items-center justify-center gap-1.5 rounded-lg border border-key-edge bg-key px-3.5 font-normal hc:font-semibold whitespace-nowrap active:bg-tap'
</script>

<template>
  <div class="order-last flex items-center gap-2 @max-[20rem]/app:justify-stretch">
    <span v-if="invoice.kind === 'loading'" class="flex min-h-13 items-center text-sm text-muted" role="status">{{ t('office.invoice.loading') }}</span>
    <template v-else-if="invoice.kind === 'failed'">
      <span class="text-sm font-semibold text-problem" role="alert">{{ t('office.invoice.failed') }}</span>
      <button type="button" :class="secondary" @click="emit('retry')">{{ t('office.notice.tryAgain') }}</button>
    </template>
    <template v-else>
      <a :href="invoice.url" target="_blank" rel="noopener" :class="secondary" class="@max-[20rem]/app:flex-1" :aria-label="t('office.invoice.viewNumber', { number: invoice.number })">
        {{ t('office.invoice.view') }}
      </a>
      <button type="button" :class="secondary" class="max-desk:hidden" :aria-label="t('office.invoice.printNumber', { number: invoice.number })" @click="emit('print', invoice.url)">
        <AppIcon name="printer" :size="20" />
        <span>{{ t('office.invoice.print') }}</span>
      </button>
    </template>
  </div>
</template>
