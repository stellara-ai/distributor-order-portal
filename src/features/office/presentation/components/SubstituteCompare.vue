<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type Cents, lineAmount, type Thousandths } from '@core/money'

import { useFormat } from '@/shared/format'

interface Side {
  quantity: Thousandths
  /** How it is sold; absent for something written in. */
  unit?: string
  unitPrice: Cents | null
}

/** A line and what is sent instead of it, one above the other: how much of what unit, what each comes to, and the difference. */
const props = defineProps<{ before: Side; now: Side }>()

const { t } = useI18n()
const format = useFormat()

const amountOf = ({ quantity, unitPrice }: Side) => (unitPrice === null ? undefined : lineAmount(unitPrice, quantity))
const rows = computed(() => [
  { key: 'before', name: t('office.edit.before'), side: props.before, amount: amountOf(props.before) },
  { key: 'now', name: t('office.edit.now'), side: props.now, amount: amountOf(props.now) },
])
const difference = computed(() => {
  const [before, now] = rows.value.map((row) => row.amount)
  // Until there is a quantity there is nothing to compare.
  if (before === undefined || now === undefined || props.now.quantity === 0 || before === now) return undefined
  return now > before ? t('office.edit.more', { amount: format.money(now - before) }) : t('office.edit.less', { amount: format.money(before - now) })
})
</script>

<template>
  <dl class="mt-3 border-t border-line pt-2" aria-live="polite">
    <div v-for="row in rows" :key="row.key" class="flex flex-wrap items-baseline gap-x-3 py-0.5" :class="row.key === 'now' ? 'font-bold' : 'text-muted'">
      <dt class="w-14 shrink-0 text-sm">{{ row.name }}</dt>
      <dd class="tabular flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
        <span class="min-w-0 [overflow-wrap:anywhere]">
          {{ row.side.unit ? t('office.edit.times', { quantity: format.quantity(row.side.quantity), unit: row.side.unit }) : format.quantity(row.side.quantity) }}
        </span>
        <span class="ml-auto whitespace-nowrap">{{ row.amount === undefined ? t('order.noPrice') : format.money(row.amount) }}</span>
      </dd>
    </div>
    <div v-if="difference" class="flex justify-end">
      <dt class="sr-only">{{ t('office.edit.difference') }}</dt>
      <dd class="tabular text-sm font-semibold">{{ difference }}</dd>
    </div>
  </dl>
</template>
