<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { InvoiceLinkState } from './invoiceLink'

/** The order's invoice, opened in the browser's own viewer. Until it is made, says that it is on its way. */
defineProps<{ invoice: InvoiceLinkState }>()
const emit = defineEmits<{ retry: [] }>()

const { t } = useI18n()
const button = 'raised pressable flex min-h-12 w-full items-center justify-center rounded-lg border border-key-edge bg-key px-4 text-center font-normal hc:font-semibold active:bg-tap'
</script>

<template>
  <p v-if="invoice.kind === 'coming'" class="flex min-h-12 items-center justify-center rounded-lg bg-well px-4 text-center text-muted" role="status">{{ t('invoice.coming') }}</p>
  <button v-else-if="invoice.kind === 'failed'" type="button" :class="button" @click="emit('retry')">{{ t('invoice.failed') }}</button>
  <p v-else-if="invoice.kind === 'loading'" class="tabular flex min-h-12 items-center justify-center rounded-lg bg-well px-4 text-center text-muted">{{ t('invoice.open', { number: invoice.number }) }}</p>
  <a v-else :href="invoice.url" target="_blank" rel="noopener" :class="button" class="tabular [overflow-wrap:anywhere]">{{ t('invoice.open', { number: invoice.number }) }}</a>
</template>
