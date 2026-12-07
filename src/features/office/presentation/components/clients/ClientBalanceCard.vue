<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import FoldPanel from '@/shared/FoldPanel.vue'
import { useFormat } from '@/shared/format'
import type { ClientBalance, OwedInvoiceLine } from '../../../model/payments'

/**
 * What a client owes, how much of it is overdue, its credit, what is owed split by age, and each
 * location's share where it has more than one, each folding open to its invoices still owed, oldest
 * first. The database's figures, shown as they come.
 */
const props = defineProps<{
  balance: ClientBalance
  /** The location folded open. */
  openPlace?: string
  /** The client's invoices still owed, once read (they are read when a location first opens). */
  invoices?: OwedInvoiceLine[]
}>()
const emit = defineEmits<{ place: [locationId: string] }>()
const { t } = useI18n()
const format = useFormat()

const aging = computed(() => [
  { key: 'current', label: t('office.clientMoney.current'), cents: props.balance.currentCents },
  { key: '1to30', label: t('office.clientMoney.late1to30'), cents: props.balance.overdue1to30Cents },
  { key: '31to60', label: t('office.clientMoney.late31to60'), cents: props.balance.overdue31to60Cents },
  { key: '61to90', label: t('office.clientMoney.late61to90'), cents: props.balance.overdue61to90Cents },
  { key: '90plus', label: t('office.clientMoney.late90Plus'), cents: props.balance.overdue90PlusCents },
])
const owingLocations = computed(() => (props.balance.locations.length > 1 ? props.balance.locations.filter((place) => place.owedCents > 0) : []))
const invoicesAt = (locationId: string) => (props.invoices ?? []).filter((invoice) => invoice.locationId === locationId).sort((a, b) => a.date.localeCompare(b.date))
</script>

<template>
  <div class="py-3">
    <p class="tabular text-2xl font-bold">
      {{ balance.owedCents > 0 ? t('office.clientMoney.owes', { amount: format.money(balance.owedCents) }) : t('office.clientMoney.nothingOwed') }}
    </p>
    <p v-if="balance.overdueCents > 0 || balance.creditCents > 0" class="tabular mt-0.5 flex flex-wrap gap-x-3 font-semibold">
      <span v-if="balance.overdueCents > 0" class="text-problem">{{ t('office.clientMoney.overdue', { amount: format.money(balance.overdueCents) }) }}</span>
      <span v-if="balance.creditCents > 0" class="text-ok">{{ t('office.clientMoney.credit', { amount: format.money(balance.creditCents) }) }}</span>
    </p>
    <template v-if="balance.owedCents > 0">
      <h3 class="quiet-label mt-4 mb-1">{{ t('office.clientMoney.aging') }}</h3>
      <dl class="grid gap-y-1 @[30rem]/money:grid-cols-5 @[30rem]/money:gap-x-4">
        <div v-for="bucket in aging" :key="bucket.key" class="flex justify-between gap-2 @[30rem]/money:block">
          <dt class="text-sm text-muted">{{ bucket.label }}</dt>
          <dd class="tabular font-semibold" :class="bucket.cents > 0 && bucket.key !== 'current' ? 'text-problem' : bucket.cents === 0 ? 'text-muted' : ''">{{ format.money(bucket.cents) }}</dd>
        </div>
      </dl>
    </template>
    <template v-if="owingLocations.length > 0">
      <h3 class="quiet-label mt-4 mb-1">{{ t('office.clientMoney.byLocation') }}</h3>
      <ul class="-mx-2">
        <li v-for="place in owingLocations" :key="place.locationId">
          <button type="button" class="pressable flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-well active:bg-tap" :aria-expanded="openPlace === place.locationId" @click="emit('place', place.locationId)">
            <span class="min-w-0 flex-1 break-words">{{ place.locationName }}</span>
            <span class="tabular flex shrink-0 flex-col items-end font-semibold sm:flex-row sm:items-baseline sm:gap-2">
              <span>{{ format.money(place.owedCents) }}</span>
              <span v-if="place.overdueCents > 0" class="text-sm text-problem">{{ t('office.clientMoney.overdue', { amount: format.money(place.overdueCents) }) }}</span>
            </span>
            <AppIcon name="chevron-down" :size="18" class="shrink-0 text-muted transition-transform duration-(--motion-fold) ease-(--ease-out-premium) motion-reduce:transition-none" :class="openPlace === place.locationId ? 'rotate-180' : ''" />
          </button>
          <FoldPanel :open="openPlace === place.locationId">
            <p v-if="!invoices" class="px-2 py-2 text-sm text-muted">{{ t('common.loading') }}</p>
            <ul v-else class="mx-2 mb-2 divide-y divide-line rounded-lg bg-well/60 px-3">
              <li v-for="invoice in invoicesAt(place.locationId)" :key="invoice.id" class="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                <span class="min-w-0 flex-1">
                  <span class="font-semibold">{{ t('office.clientMoney.invoice', { number: invoice.number }) }}</span>
                  <span class="text-muted">{{ t('order.summary.separator') }}{{ format.dayOfMonth(invoice.date) }}</span>
                </span>
                <span class="tabular flex shrink-0 flex-col items-end">
                  <span class="font-semibold">{{ format.money(invoice.owedCents) }}</span>
                  <span v-if="invoice.daysOverdue > 0" class="text-problem">{{ t('office.clientMoney.daysLate', invoice.daysOverdue) }}</span>
                </span>
              </li>
            </ul>
          </FoldPanel>
        </li>
      </ul>
    </template>
  </div>
</template>
