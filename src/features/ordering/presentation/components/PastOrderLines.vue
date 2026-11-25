<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'

import { lineAmount } from '@core/money'
import type { AddedByOffice, LineChange } from '@core/orderChanges'
import { summarizeSentOrder } from '@core/ordering'

import { useFormat } from '@/shared/format'
import LineChangeFlag from '@/shared/LineChangeFlag.vue'
import type { AppLocale } from '@/shared/i18n'
import { withSubstitutes } from '@/shared/lineOrder'
import { quantityColumn } from '@/shared/quantityColumn'
import type { PastOrder } from '../../model'

/**
 * What a past order held: each product with its quantity and amount, requests, and
 * the total. Where the office changed a line, the chef sees what they ordered
 * crossed out beside the new quantity, or the line crossed out with the reason.
 */
const props = defineProps<{ order: PastOrder; /** By product; empty when the business shows no photos. */ photos: ReadonlyMap<string, string> }>()

const { t, locale } = useI18n()
const format = useFormat()
const lang = computed(() => locale.value as AppLocale)
const summary = computed(() => summarizeSentOrder(props.order))

interface Row {
  id: string
  name: string
  /** Under the name: the unit, or what a request means for its price. */
  detail: string
  quantity: number
  /** The amount, or "No price"; empty for a request the office has not priced. */
  amount: string
  unpriced: boolean
  change?: LineChange
  added?: AddedByOffice
}

const all = computed<Row[]>(() => [
  ...props.order.lines.map((line) => ({
    id: line.productId,
    name: line.name[lang.value],
    detail: line.unit[lang.value],
    quantity: line.quantity,
    amount: line.unitPrice === null ? t('order.noPrice') : format.money(lineAmount(line.unitPrice, line.quantity)),
    unpriced: line.unitPrice === null,
    change: line.change,
    added: line.added,
  })),
  ...props.order.requests
    .filter((request) => request.quantity > 0 || request.change)
    .map((request) => {
      const price = request.unitPrice ?? null
      return {
        id: request.id,
        name: request.text,
        detail: price === null ? t('order.request.notPriced') : t('order.request.short'),
        quantity: request.quantity,
        amount: price === null ? '' : format.money(lineAmount(price, request.quantity)),
        unpriced: price === null,
        change: request.change,
        added: request.added,
      }
    }),
])

const names = computed(() => new Map(all.value.map((row) => [row.id, row.name])))
const rows = computed(() => withSubstitutes(all.value))

/** Photos that did not load: their place stays, empty. */
const failed = reactive(new Set<string>())

const columns = computed(() => `${quantityColumn(rows.value.map((row) => format.quantity(row.quantity)), 2.5)} ${props.photos.size > 0 ? '3rem ' : ''}minmax(0, 1fr)`)
</script>

<template>
  <!-- In a panel of fixed height the products scroll and the total stays in view. -->
  <div class="flex min-h-0 flex-col">
    <ul class="-mr-(--scroll-lane) min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
      <li v-for="row in rows" :key="row.id" :style="{ gridTemplateColumns: columns }" class="grid gap-x-3 border-b border-line py-2.5 last:border-0">
        <span class="tabular text-right">
          <span class="block font-bold" :class="row.quantity === 0 ? 'text-muted' : 'text-brand-text'">{{ format.quantity(row.quantity) }}</span>
          <s v-if="row.change" class="block text-sm text-muted">{{ format.quantity(row.change.originalQuantity) }}</s>
        </span>
        <!-- A product without a photo keeps its place, so the names line up. -->
        <span v-if="photos.size > 0" class="size-12 overflow-hidden rounded-lg bg-well">
          <img v-if="photos.has(row.id) && !failed.has(row.id)" :src="photos.get(row.id)" alt="" width="48" height="48" loading="lazy" decoding="async" class="size-full object-cover" :class="row.quantity === 0 ? 'opacity-40' : ''" @error="failed.add(row.id)" />
        </span>
        <span class="min-w-0">
          <span class="block font-semibold [overflow-wrap:anywhere]" :class="row.quantity === 0 ? 'text-muted line-through' : ''">
            {{ row.name }}
          </span>
          <span class="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span class="text-muted">{{ row.detail }}</span>
            <span v-if="row.quantity > 0 && row.amount" class="tabular ml-auto" :class="row.unpriced ? 'text-muted' : ''">{{ row.amount }}</span>
          </span>
          <LineChangeFlag
            v-if="row.change || row.added"
            class="mt-1"
            :change="row.change"
            :added="row.added"
            :instead="row.added?.substitutes && names.get(row.added.substitutes)"
          />
        </span>
      </li>
      <li v-if="order.note" class="py-2">
        <span class="block text-sm text-muted">{{ t('order.note') }}</span>
        <span class="block whitespace-pre-line [overflow-wrap:anywhere]">{{ order.note }}</span>
      </li>
    </ul>
    <p class="mt-2 flex shrink-0 items-baseline justify-between gap-3 border-t border-line-strong pt-2">
      <span class="text-sm text-muted">{{ t('order.summary.products', summary.productCount) }}</span>
      <span class="tabular text-xl" :class="order.status === 'canceled' ? 'text-muted line-through' : 'font-bold'">{{ format.money(summary.total) }}</span>
    </p>
  </div>
</template>
