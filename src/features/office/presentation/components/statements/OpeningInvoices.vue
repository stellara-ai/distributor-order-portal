<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import { vListKeys } from '@/shared/listKeys'

/**
 * The invoices before the opening balance's day, a client at a time with what its one payment
 * settles: each ticked as already paid, unticked while still owed. A tap flips it.
 */
defineProps<{
  groups: { clientId: string; clientName: string; settlesCents: number; invoices: { id: string; number: string; date: string; owedCents: number }[] }[]
  isOpen: (number: string) => boolean
}>()
const emit = defineEmits<{ toggle: [number: string] }>()
const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <div v-list-keys class="flex flex-col gap-4">
    <section v-for="group in groups" :key="group.clientId" class="ui-card overflow-hidden rounded-lg">
      <h3 class="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3 font-semibold">
        <span class="min-w-0 [overflow-wrap:anywhere]">{{ group.clientName }}</span>
        <span class="tabular shrink-0">{{ format.money(group.settlesCents) }}</span>
      </h3>
      <ul>
        <li v-for="invoice in group.invoices" :key="invoice.id" class="border-b border-line last:border-b-0">
          <button type="button" class="pressable flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-tap" :aria-pressed="!isOpen(invoice.number)" @click="emit('toggle', invoice.number)">
            <span class="flex size-6 shrink-0 items-center justify-center rounded-full border-2" :class="isOpen(invoice.number) ? 'border-muted' : 'border-brand bg-brand text-on-brand'">
              <AppIcon v-if="!isOpen(invoice.number)" name="check" :size="16" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ t('office.invoiceShort', { number: invoice.number }) }}</span>
              <span class="block text-sm text-muted">{{ format.day(invoice.date) }}</span>
            </span>
            <span class="tabular shrink-0 text-right" :class="isOpen(invoice.number) ? 'font-semibold' : 'text-muted'">
              <span class="block">{{ format.money(invoice.owedCents) }}</span>
              <span class="block text-sm">{{ isOpen(invoice.number) ? t('office.opening.stillOwed') : t('office.payment.paid') }}</span>
            </span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
