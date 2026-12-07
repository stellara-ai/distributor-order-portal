<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { OwedInvoiceLine } from '../../model/payments'

/** One owed invoice in Record payment: tick it, and once ticked, what the payment does to it. */
defineProps<{ invoice: OwedInvoiceLine; ticked: boolean; pays?: string; short?: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <li class="border-b border-line last:border-b-0">
    <button type="button" class="pressable flex min-h-12 w-full items-center gap-3 py-2 text-left" :aria-pressed="ticked" @click="emit('toggle')">
      <span class="flex size-6 shrink-0 items-center justify-center rounded-full border-2" :class="ticked ? 'border-brand bg-brand text-on-brand' : 'border-muted'">
        <AppIcon v-if="ticked" name="check" :size="16" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block font-semibold">{{ t('office.invoiceShort', { number: invoice.number }) }}</span>
        <span class="block truncate text-sm text-muted">{{ format.dayOfMonth(invoice.date) }}{{ t('order.summary.separator') }}{{ invoice.locationName }}</span>
      </span>
      <span class="tabular shrink-0 text-right">
        <span class="block">{{ format.money(invoice.owedCents) }}</span>
        <span v-if="ticked && pays" class="block text-sm" :class="short ? 'text-problem' : 'text-muted'">{{ pays }}</span>
      </span>
    </button>
  </li>
</template>
