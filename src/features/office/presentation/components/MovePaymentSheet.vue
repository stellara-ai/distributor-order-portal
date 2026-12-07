<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { OwedInvoiceLine } from '../../model/payments'

/**
 * Moving money applied to one invoice onto another of the client's (payments-spec.md, section 9): the
 * invoice it leaves owes it again, and the one picked is paid from it, up to what it owes; anything
 * more stays as credit. Each invoice the client still owes is listed, oldest first, apart from the
 * one it leaves.
 */
const props = defineProps<{
  /** What is moved, and from which invoice: "$120.00 from invoice 1005". */
  about: string
  leaving?: string
  invoices: readonly OwedInvoiceLine[]
  loading: boolean
  busy: boolean
  error?: string
}>()
const emit = defineEmits<{ move: [invoiceId: string] }>()
const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
defineExpose({ open: () => sheet.value?.open(), close: () => sheet.value?.close() })

const others = computed(() => props.invoices.filter((invoice) => invoice.id !== props.leaving))
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.payment.moveTitle')">
    <div class="px-4 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5">
      <p class="text-muted">{{ about }}</p>
      <p v-if="loading" class="py-3 text-muted">{{ t('common.loading') }}</p>
      <p v-else-if="others.length === 0" class="py-3 text-muted">{{ t('office.payment.nothingElseOwed') }}</p>
      <ul v-else class="mt-2" data-vaul-no-drag>
        <li v-for="invoice in others" :key="invoice.id" class="border-b border-line last:border-b-0">
          <button type="button" class="pressable flex min-h-12 w-full items-center gap-3 py-2 text-left disabled:opacity-60" :disabled="busy" @click="emit('move', invoice.id)">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ t('office.invoiceShort', { number: invoice.number }) }}</span>
              <span class="block truncate text-sm text-muted">{{ format.dayOfMonth(invoice.date) }}{{ t('order.summary.separator') }}{{ invoice.locationName }}</span>
            </span>
            <span class="tabular shrink-0">{{ format.money(invoice.owedCents) }}</span>
          </button>
        </li>
      </ul>
      <p v-if="busy" class="mt-3 text-muted" role="status">{{ t('common.saving') }}</p>
      <p v-if="error" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
    </div>
  </SheetDialog>
</template>
