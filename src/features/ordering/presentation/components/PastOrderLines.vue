<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { lineAmount } from '@core/money'
import type { AddedByOffice, LineChange } from '@core/orderChanges'

import { useFormat } from '@/shared/format'
import LineChangeFlag from '@/shared/LineChangeFlag.vue'
import ProductThumb from '@/shared/ProductThumb.vue'
import type { AppLocale } from '@/shared/i18n'
import { displayCase } from '@/shared/productName'
import { withSubstitutes } from '@/shared/lineOrder'
import { quantityColumn } from '@/shared/quantityColumn'
import type { PastOrder } from '../../model'

/**
 * What a past order held: each product with its quantity and amount, requests, and
 * its note. Where the office changed a line, the chef sees what they ordered
 * crossed out beside the new quantity, or the line crossed out with the reason. Laid out as the
 * office's order lines: the quantity in its own column, the photo beside the name, the unit and
 * its price under it, the line's amount at the right.
 */
const props = defineProps<{ order: PastOrder; /** By product; empty when the business shows no photos. */ photos: ReadonlyMap<string, string> }>()

const { t, locale } = useI18n()
const format = useFormat()
const lang = computed(() => locale.value as AppLocale)

interface Row {
  id: string
  name: string
  /** Under the name: the unit, or what a request means for its price. */
  detail: string
  /** The unit's price, beside the unit. */
  price?: string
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
    name: displayCase(line.name[lang.value]),
    detail: displayCase(line.unit[lang.value]),
    ...(line.unitPrice === null ? {} : { price: format.money(line.unitPrice) }),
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

// As wide as the longest quantity, so the product's name and photo get the room.
const quantityWidth = computed(() => quantityColumn(rows.value.map((row) => format.quantity(row.quantity)), 0))
</script>

<template>
  <ul>
    <li
      v-for="row in rows"
      :key="row.id"
      :style="{ gridTemplateColumns: `${quantityWidth} minmax(0, 1fr)` }"
      class="grid gap-x-3 border-b border-line py-2.5 last:border-0"
      :class="photos.size > 0 ? 'items-start' : 'items-baseline'"
    >
      <span class="tabular text-right">
        <span class="block text-lg font-semibold" :class="[row.quantity === 0 ? 'text-muted' : 'text-brand-text', photos.size > 0 ? 'leading-6' : '']">{{ format.quantity(row.quantity) }}</span>
        <s v-if="row.change" class="block text-sm text-muted">{{ format.quantity(row.change.originalQuantity) }}</s>
      </span>
      <span class="flex min-w-0 items-start gap-3">
        <!-- A product without a photo keeps the same tile, so the names line up. -->
        <ProductThumb v-if="photos.size > 0" :src="photos.get(row.id)" class="mt-0.5" :class="row.quantity === 0 ? 'opacity-40' : ''" />
        <span class="min-w-0 flex-1">
          <span class="block font-figure [overflow-wrap:anywhere]" :class="row.quantity === 0 ? 'text-muted line-through' : ''">{{ row.name }}</span>
          <span class="flex flex-wrap items-baseline justify-between gap-x-3">
            <span class="text-sm text-muted">
              {{ row.detail }}
              <!-- The dot stays with the price when it goes to a second line. -->
              <span v-if="row.price" class="whitespace-nowrap">{{ t('order.summary.separator').trim() }} {{ row.price }}</span>
            </span>
            <span v-if="row.quantity > 0 && row.amount" class="tabular ml-auto font-figure" :class="row.unpriced ? 'text-muted' : ''">{{ row.amount }}</span>
          </span>
          <LineChangeFlag
            v-if="row.change || row.added"
            class="mt-1"
            :change="row.change"
            :added="row.added"
            :instead="row.added?.substitutes && names.get(row.added.substitutes)"
          />
        </span>
      </span>
    </li>
    <li v-if="order.note" class="py-2">
      <span class="block text-sm text-muted">{{ t('order.note') }}</span>
      <span class="block whitespace-pre-line [overflow-wrap:anywhere]">{{ order.note }}</span>
    </li>
  </ul>
</template>
